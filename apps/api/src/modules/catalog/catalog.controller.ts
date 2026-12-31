import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';

import { AppHttpException } from '#errors/app-http.exception.js';
import { ErrorCode } from '#errors/error.code.js';
import {
  isValidIsoDate,
  resolveStayDateWindow,
} from '#modules/catalog/domain/calendar-date.util.js';
import {
  calendarMatrixRequestSchema,
  type CalendarMatrixRequestBody,
  villaSearchRequestSchema,
  type VillaSearchRequestBody,
} from '#modules/catalog/catalog.schema.js';
import type {
  PublicEvaluatedOffer,
  PublicRankedVilla,
  RankedVilla,
  StayDayType,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';
import {
  buildSearchAdvisorSummary,
  computeSubregionStats,
  evaluateVillaForCriteria,
  rankCanonicalVillasWithNearMatches,
} from '#modules/catalog/domain/villa-ranker.js';
import { LiveQuoteAggregatorService } from '#modules/catalog/providers/live-quote-aggregator.service.js';
import { CatalogCalendarService } from '#modules/catalog/services/catalog-calendar.service.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';
import {
  buildVillaFeatureCollection,
  computePrivacySafePin,
} from '#modules/geo/domain/geojson-rfc7946.builder.js';
import { ZodValidationPipe } from '#pipes/zod-validation.pipe.js';

function sanitizeVillaForPublic(
  villa: RankedVilla,
  stayQuery: {
    adults?: number;
    childrenUnder5?: number;
    nights: number;
    checkIn: string;
    checkOut: string;
  },
): PublicRankedVilla {
  const safePin = computePrivacySafePin(villa.publicId, villa.centroidLat, villa.centroidLng);

  const toPublicOffer = (o: RankedVilla['evaluatedOffers'][number]): PublicEvaluatedOffer => {
    const { obfuscatedLat: _lat, obfuscatedLng: _lng, dailyCalendar: _cal, ...rest } = o;
    const qs = new URLSearchParams({
      quotedTotalToman: String(o.pricing.realTotalToman),
      nights: String(stayQuery.nights),
      checkIn: stayQuery.checkIn,
      checkOut: stayQuery.checkOut,
    });
    if (stayQuery.adults) qs.set('adults', String(stayQuery.adults));
    if (stayQuery.childrenUnder5) qs.set('childrenUnder5', String(stayQuery.childrenUnder5));

    return {
      ...rest,
      clickoutPath: `/api/v1/out/${encodeURIComponent(villa.publicId)}/${o.platform}?${qs.toString()}`,
    };
  };

  const evaluatedOffers = villa.evaluatedOffers.map(toPublicOffer);
  const winningOffer =
    evaluatedOffers.find((o) => o.platformOfferId === villa.winningOffer.platformOfferId) ??
    evaluatedOffers[0];
  const highestOffer =
    evaluatedOffers.find((o) => o.platformOfferId === villa.highestOffer.platformOfferId) ??
    evaluatedOffers[evaluatedOffers.length - 1];

  const {
    footprintGeoJson: _fg,
    footprintAreaSqm: _fa,
    uncertaintyReductionPct: _ur,
    offers: _rawOffers,
    evaluatedOffers: _ev,
    winningOffer: _win,
    highestOffer: _hi,
    ...publicRest
  } = villa;

  return {
    ...publicRest,
    centroidLat: safePin.lat,
    centroidLng: safePin.lng,
    publicPinLat: safePin.lat,
    publicPinLng: safePin.lng,
    locationPrivacyProtected: true,
    evaluatedOffers,
    winningOffer,
    highestOffer,
  };
}

function parseStayCriteriaFromQuery(
  query: Record<string, string | undefined>,
): VillaSearchCriteria {
  const guests = Math.min(20, Math.max(1, Number(query.guests) || 4));
  const adults = query.adults ? Math.min(20, Math.max(1, Number(query.adults) || 4)) : undefined;
  const childrenUnder5 = Math.min(10, Math.max(0, Number(query.childrenUnder5) || 0));
  const nights = Math.min(14, Math.max(1, Number(query.nights) || 2));
  const isWeekend = query.isWeekend === 'false' ? false : true;
  const rawDayType = query.dayType;
  const dayType: StayDayType | undefined =
    rawDayType === 'weekday' ||
    rawDayType === 'weekend' ||
    rawDayType === 'mixed' ||
    rawDayType === 'peak'
      ? rawDayType
      : undefined;

  const checkIn = isValidIsoDate(query.checkIn) ? query.checkIn : undefined;
  const checkOut = isValidIsoDate(query.checkOut) ? query.checkOut : undefined;

  return {
    guests,
    adults,
    childrenUnder5,
    nights,
    isWeekend,
    dayType,
    checkIn,
    checkOut,
    sortMode: 'smart',
    requireVerifiedWarmPool: false,
    requireAsphaltRoad: false,
    requireSignal4g: false,
    requireNoStairs: false,
    onlyAvailable: false,
  };
}

@Controller('villas')
export class CatalogController {
  constructor(
    private readonly store: CatalogStoreService,
    private readonly liveQuotesAggregator: LiveQuoteAggregatorService,
    private readonly calendarService: CatalogCalendarService,
  ) {}

  @Post('search')
  @HttpCode(HttpStatus.OK)
  search(@Body(new ZodValidationPipe(villaSearchRequestSchema)) body: VillaSearchRequestBody) {
    const allVillas = this.store.getAllVillas();
    const resolvedDates = resolveStayDateWindow(body);
    const { villas: ranked, nearMatches: nearRanked } = rankCanonicalVillasWithNearMatches(
      allVillas,
      body,
    );
    const subregionStats = computeSubregionStats(allVillas, body);
    const advisorSummary = buildSearchAdvisorSummary(ranked, body);

    const stayMeta = {
      adults: body.adults ?? Math.max(1, body.guests - (body.childrenUnder5 ?? 0)),
      childrenUnder5: body.childrenUnder5 ?? 0,
      nights: resolvedDates.stayDates.length,
      checkIn: resolvedDates.checkIn,
      checkOut: resolvedDates.checkOut,
    };

    const villas = ranked.map((v) => sanitizeVillaForPublic(v, stayMeta));
    const nearMatches = nearRanked.map((v) => sanitizeVillaForPublic(v, stayMeta));

    const mapFeatures = buildVillaFeatureCollection(
      villas.map((v) => ({
        publicId: v.publicId,
        canonicalTitle: v.canonicalTitle,
        subregion: v.subregion,
        centroidLat: v.publicPinLat,
        centroidLng: v.publicPinLng,
        winningTotalToman: v.winningOffer.pricing.realTotalToman,
        winningPlatform: v.winningOffer.platform,
        arbitrageSavingPct: v.arbitrageSavingPct,
        doubleBookingRisk: v.doubleBookingRisk,
        doubleBookingRiskLevel: v.doubleBookingRiskLevel ?? 'none',
        matchScore: v.matchScore,
      })),
    );

    return {
      totalMatched: villas.length,
      resolvedDates: {
        checkIn: resolvedDates.checkIn,
        checkOut: resolvedDates.checkOut,
        nights: resolvedDates.stayDates.length,
        jalaliRangeLabel: resolvedDates.jalaliRangeLabel,
      },
      advisorSummary,
      subregionStats,
      pipelineSummary: this.store.getPipelineSummary(),
      villas,
      nearMatches,
      mapFeatures,
    };
  }

  @Post('calendar-matrix')
  @HttpCode(HttpStatus.OK)
  calendarMatrix(
    @Body(new ZodValidationPipe(calendarMatrixRequestSchema)) body: CalendarMatrixRequestBody,
  ) {
    const { pattern, ...criteria } = body;
    return this.calendarService.getCalendarMatrix(criteria, pattern);
  }

  @Get('metrics/pipeline')
  pipelineMetrics() {
    return this.store.getPipelineSummary();
  }

  @Get(':publicId/date-shifts')
  dateShifts(
    @Param('publicId') publicId: string,
    @Query() query: Record<string, string | undefined>,
  ) {
    const villa = this.store.findByPublicId(publicId);
    if (!villa) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.VillaNotFound,
        `Villa '${publicId}' was not found`,
      );
    }

    const criteria = parseStayCriteriaFromQuery(query);
    return this.calendarService.getVillaDateShifts(villa, criteria);
  }

  @Get(':publicId/live-quotes')
  async liveQuotes(
    @Param('publicId') publicId: string,
    @Query() query: Record<string, string | undefined>,
  ) {
    const villa = this.store.findByPublicId(publicId);
    if (!villa) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.VillaNotFound,
        `Villa '${publicId}' was not found`,
      );
    }

    const criteria = parseStayCriteriaFromQuery(query);
    const evaluated = evaluateVillaForCriteria(villa, criteria);
    const checkedAt = new Date().toISOString();
    const quotes = await this.liveQuotesAggregator.quoteEvaluatedOffers(
      evaluated?.evaluatedOffers ?? [],
      criteria,
    );

    return {
      publicId: villa.publicId,
      checkedAt,
      quotes,
    };
  }

  @Get(':publicId')
  getOne(@Param('publicId') publicId: string, @Query() query: Record<string, string | undefined>) {
    const villa = this.store.findByPublicId(publicId);
    if (!villa) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.VillaNotFound,
        `Villa '${publicId}' was not found`,
      );
    }

    const criteria = parseStayCriteriaFromQuery(query);
    const maxAllowedGuests = Math.max(...villa.offers.map((o) => o.maxCapacity));
    const requestedChildren = criteria.childrenUnder5 ?? 0;
    const requestedAdults = criteria.adults ?? Math.max(1, criteria.guests - requestedChildren);
    const requestedTotal = requestedAdults + requestedChildren;
    const capacityExceeded = requestedTotal > maxAllowedGuests;

    const effectiveAdults = capacityExceeded
      ? Math.max(1, maxAllowedGuests - Math.min(requestedChildren, maxAllowedGuests - 1))
      : requestedAdults;
    const effectiveChildren = capacityExceeded
      ? Math.min(requestedChildren, Math.max(0, maxAllowedGuests - effectiveAdults))
      : requestedChildren;

    const evaluated = evaluateVillaForCriteria(villa, {
      ...criteria,
      adults: effectiveAdults,
      childrenUnder5: effectiveChildren,
      guests: effectiveAdults + effectiveChildren,
    });
    if (!evaluated) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.VillaNotFound,
        `Villa '${publicId}' has no evaluable offers`,
      );
    }

    const resolvedDates = resolveStayDateWindow(criteria);
    return {
      ...sanitizeVillaForPublic(evaluated, {
        adults: effectiveAdults,
        childrenUnder5: effectiveChildren,
        nights: resolvedDates.stayDates.length,
        checkIn: resolvedDates.checkIn,
        checkOut: resolvedDates.checkOut,
      }),
      capacityExceeded,
      maxAllowedGuests,
    };
  }
}
