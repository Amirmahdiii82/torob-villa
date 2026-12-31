import {
  addDaysIso,
  diffDaysIso,
  formatJalaliRangeFa,
  getIranDayKindForIso,
  getTehranTodayIso,
  resolveStayDateWindow,
} from '#modules/catalog/domain/calendar-date.util.js';
import type {
  CalendarDayKind,
  CalendarDayPrice,
  CalendarMatrixResponse,
  CalendarPriceTier,
  CanonicalVillaRecord,
  DateShiftOption,
  FlexibleDatePattern,
  FlexibleWindowOption,
  StayDayType,
  VillaDateShiftsResponse,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';
import {
  calculateRealOfferPrice,
  resolveGuestBreakdown,
} from '#modules/catalog/domain/villa-pricing.engine.js';
import { evaluateVillaForCriteria } from '#modules/catalog/domain/villa-ranker.js';
import { computePrivacySafePin } from '#modules/geo/domain/geojson-rfc7946.builder.js';

const MIN_MEANINGFUL_SPREAD_PCT = 15;

function isInsideBbox(lng: number, lat: number, bbox?: [number, number, number, number]): boolean {
  if (!bbox) return true;
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
}

function matchesStaticVillaFilters(
  villa: CanonicalVillaRecord,
  criteria: VillaSearchCriteria,
): boolean {
  const { totalGuests } = resolveGuestBreakdown(criteria);
  if (!villa.offers.some((o) => totalGuests <= o.maxCapacity)) return false;

  if (criteria.subregion && villa.subregion !== criteria.subregion) return false;
  if (criteria.bbox) {
    const pin = computePrivacySafePin(villa.publicId, villa.centroidLat, villa.centroidLng);
    if (!isInsideBbox(pin.lng, pin.lat, criteria.bbox)) return false;
  }
  if (criteria.propertyType && villa.propertyType !== criteria.propertyType) return false;
  if (criteria.minBedrooms && villa.bedrooms < criteria.minBedrooms) return false;
  if (criteria.onlyVerifiedSafe && villa.doubleBookingRiskLevel === 'high') return false;

  if (criteria.requireVerifiedWarmPool && villa.claims.pool_temp?.status === 'contradicted') {
    return false;
  }
  if (criteria.requireAsphaltRoad && villa.claims.road_asphalt?.status === 'contradicted') {
    return false;
  }
  if (criteria.requireSignal4g && villa.claims.mobile_signal_4g?.status === 'contradicted') {
    return false;
  }
  if (criteria.requireNoStairs && villa.claims.no_stairs_elderly?.status === 'contradicted') {
    return false;
  }

  if (criteria.amenities && criteria.amenities.length > 0) {
    const set = new Set(villa.amenities ?? []);
    if (!criteria.amenities.every((a) => set.has(a))) return false;
  }

  return true;
}

function inferWindowDayType(dates: readonly string[], hasPeak: boolean): StayDayType {
  if (hasPeak) return 'peak';
  let wknd = 0;
  let wkday = 0;
  for (const iso of dates) {
    if (getIranDayKindForIso(iso) === 'weekend') wknd += 1;
    else wkday += 1;
  }
  if (wknd > 0 && wkday > 0) return 'mixed';
  return wknd > 0 ? 'weekend' : 'weekday';
}

function medianOf(sorted: readonly number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Computes the 35-day all-in nightly floor price matrix (with extra-guest fees, child-age rules,
 * and platform guest commissions — never raw drip base prices) plus top flexible date windows.
 */
export function computeCalendarMatrix(
  villas: readonly CanonicalVillaRecord[],
  criteria: VillaSearchCriteria,
  options: {
    startDate: string;
    calendarDays?: number;
    pattern?: FlexibleDatePattern;
    todayIso?: string;
  },
): Omit<CalendarMatrixResponse, 'cacheHit'> {
  const todayIso = options.todayIso ?? getTehranTodayIso();
  const totalDays = Math.min(42, Math.max(7, options.calendarDays ?? 35));
  const pattern: FlexibleDatePattern = options.pattern ?? 'any';
  const nights = Math.min(14, Math.max(1, criteria.nights));
  const { adults, childrenUnder5, totalGuests } = resolveGuestBreakdown(criteria);

  const eligibleVillas = villas.filter((v) => matchesStaticVillaFilters(v, criteria));
  const allDates = Array.from({ length: totalDays }, (_, i) => addDaysIso(options.startDate, i));

  // Step 1: Compute per-day all-in nightly floor prices for the user's exact guest mix.
  const rawDays = allDates.map((iso) => {
    const isPast = diffDaysIso(todayIso, iso) < 0;
    const nextIso = addDaysIso(iso, 1);
    let minNightAllInToman: number | null = null;
    let availableCount = 0;
    let hasLastMinuteDeal = false;
    let detectedKind: CalendarDayKind = getIranDayKindForIso(iso);

    if (!isPast) {
      for (const villa of eligibleVillas) {
        let villaAvailable = false;
        for (const offer of villa.offers) {
          if (totalGuests > offer.maxCapacity) continue;
          if (criteria.onlyInstantBook && !offer.isInstantBook) continue;
          const entry = offer.dailyCalendar?.[iso];
          if (entry && entry.dayKind === 'peak') detectedKind = 'peak';
          if (entry && !entry.available) continue;

          const pricing = calculateRealOfferPrice(offer, {
            guests: totalGuests,
            adults,
            childrenUnder5,
            nights: 1,
            isWeekend: detectedKind !== 'weekday',
            dayType: detectedKind === 'peak' ? 'peak' : detectedKind,
            checkIn: iso,
            checkOut: nextIso,
          });
          if (!pricing.allNightsAvailable) continue;

          villaAvailable = true;
          if (pricing.lastMinuteDiscountToman > 0) hasLastMinuteDeal = true;
          if (minNightAllInToman === null || pricing.realTotalToman < minNightAllInToman) {
            minNightAllInToman = pricing.realTotalToman;
          }
        }
        if (villaAvailable) availableCount += 1;
      }
    }

    return {
      date: iso,
      dayKind: detectedKind,
      minNightAllInToman,
      availableCount,
      hasLastMinuteDeal,
    };
  });

  // Step 2: Apply quantile color tiers ONLY when the 35-day price spread is >= 15%.
  const pricedValues = rawDays
    .map((d) => d.minNightAllInToman)
    .filter((p): p is number => p !== null && p > 0)
    .sort((a, b) => a - b);

  const minPrice = pricedValues[0] ?? 0;
  const maxPrice = pricedValues[pricedValues.length - 1] ?? 0;
  const spreadPct = minPrice > 0 ? Math.round(((maxPrice - minPrice) / minPrice) * 100) : 0;
  const hasMeaningfulSpread = pricedValues.length >= 4 && spreadPct >= MIN_MEANINGFUL_SPREAD_PCT;

  const p30 = hasMeaningfulSpread ? pricedValues[Math.floor((pricedValues.length - 1) * 0.3)] : 0;
  const p70 = hasMeaningfulSpread ? pricedValues[Math.ceil((pricedValues.length - 1) * 0.7)] : 0;

  const days: CalendarDayPrice[] = rawDays.map((d) => {
    let tier: CalendarPriceTier = 'neutral';
    if (hasMeaningfulSpread && d.minNightAllInToman !== null) {
      if (d.minNightAllInToman <= p30) tier = 'cheap';
      else if (d.minNightAllInToman >= p70) tier = 'peak';
      else tier = 'mid';
    }
    return { ...d, tier };
  });

  // Step 3: Compute golden flexible date windows for the requested stay length.
  interface RawWindow {
    checkIn: string;
    checkOut: string;
    dayType: StayDayType;
    minTotalToman: number;
    availableVillasCount: number;
  }

  const allWindows: RawWindow[] = [];
  for (let startIdx = 0; startIdx + nights <= allDates.length; startIdx++) {
    const checkIn = allDates[startIdx];
    if (diffDaysIso(todayIso, checkIn) < 0) continue;
    const stayDates = allDates.slice(startIdx, startIdx + nights);
    const checkOut = addDaysIso(checkIn, nights);

    let hasPeak = false;
    for (let k = startIdx; k < startIdx + nights; k++) {
      if (rawDays[k]?.dayKind === 'peak') hasPeak = true;
    }
    const dayType = inferWindowDayType(stayDates, hasPeak);

    let minTotalToman: number | null = null;
    let availableVillasCount = 0;

    for (const villa of eligibleVillas) {
      let villaBest: number | null = null;
      for (const offer of villa.offers) {
        if (totalGuests > offer.maxCapacity) continue;
        if (criteria.onlyInstantBook && !offer.isInstantBook) continue;
        const pricing = calculateRealOfferPrice(offer, {
          guests: totalGuests,
          adults,
          childrenUnder5,
          nights,
          isWeekend: dayType !== 'weekday',
          dayType,
          checkIn,
          checkOut,
        });
        if (!pricing.allNightsAvailable || !pricing.minStaySatisfied) continue;
        if (criteria.maxBudgetToman && pricing.realTotalToman > criteria.maxBudgetToman) continue;
        if (villaBest === null || pricing.realTotalToman < villaBest) {
          villaBest = pricing.realTotalToman;
        }
      }
      if (villaBest !== null) {
        availableVillasCount += 1;
        if (minTotalToman === null || villaBest < minTotalToman) {
          minTotalToman = villaBest;
        }
      }
    }

    if (minTotalToman !== null && availableVillasCount > 0) {
      allWindows.push({
        checkIn,
        checkOut,
        dayType,
        minTotalToman,
        availableVillasCount,
      });
    }
  }

  const weekendTotals = allWindows
    .filter((w) => w.dayType === 'weekend' || w.dayType === 'peak')
    .map((w) => w.minTotalToman)
    .sort((a, b) => a - b);
  const allTotalsSorted = allWindows.map((w) => w.minTotalToman).sort((a, b) => a - b);
  const referenceBaseline =
    weekendTotals.length > 0
      ? medianOf(weekendTotals)
      : (allTotalsSorted[Math.ceil((allTotalsSorted.length - 1) * 0.75)] ?? 0);

  const patternMatched = allWindows.filter((w) => {
    if (pattern === 'weekday') return w.dayType === 'weekday';
    if (pattern === 'weekend') return w.dayType === 'weekend' || w.dayType === 'peak';
    return true;
  });

  const sortedCandidates = [...patternMatched].sort((a, b) => {
    if (a.minTotalToman !== b.minTotalToman) return a.minTotalToman - b.minTotalToman;
    return b.availableVillasCount - a.availableVillasCount;
  });

  // Pick up to 4 well-spaced distinct golden windows (avoid showing back-to-back shifted clones).
  const chosen: RawWindow[] = [];
  for (const cand of sortedCandidates) {
    if (chosen.length >= 4) break;
    const tooClose = chosen.some(
      (picked) => Math.abs(diffDaysIso(picked.checkIn, cand.checkIn)) < 2,
    );
    if (!tooClose) chosen.push(cand);
  }
  if (chosen.length < 3) {
    for (const cand of sortedCandidates) {
      if (chosen.length >= 3) break;
      if (!chosen.some((p) => p.checkIn === cand.checkIn)) chosen.push(cand);
    }
  }

  const flexibleWindows: FlexibleWindowOption[] = chosen.map((w) => {
    const savingVsWeekendToman = Math.max(0, referenceBaseline - w.minTotalToman);
    const savingVsWeekendPct =
      referenceBaseline > 0 ? Math.round((savingVsWeekendToman / referenceBaseline) * 100) : 0;
    return {
      checkIn: w.checkIn,
      checkOut: w.checkOut,
      nights,
      dayType: w.dayType,
      jalaliRangeLabel: formatJalaliRangeFa(w.checkIn, w.checkOut),
      minTotalToman: w.minTotalToman,
      perNightAllInToman: Math.round(w.minTotalToman / nights),
      availableVillasCount: w.availableVillasCount,
      savingVsWeekendPct,
      savingVsWeekendToman,
    };
  });

  return {
    nights,
    hasMeaningfulSpread,
    spreadPct,
    days,
    flexibleWindows,
  };
}

/**
 * Evaluates ±1..3 day date shifts for a single villa, clamping negative offsets strictly to >= todayIso.
 * Only surfaces shifts that save >= 10% or >= 1,000,000 Toman, OR resolve current unavailability.
 */
export function computeVillaDateShifts(
  villa: CanonicalVillaRecord,
  criteria: VillaSearchCriteria,
  options: {
    startDate: string;
    calendarDays?: number;
    todayIso?: string;
  },
): VillaDateShiftsResponse {
  const todayIso = options.todayIso ?? getTehranTodayIso();
  const totalDays = options.calendarDays ?? 35;
  const lastCalendarDate = addDaysIso(options.startDate, totalDays - 1);
  const resolved = resolveStayDateWindow(criteria, todayIso);
  const nights = resolved.stayDates.length;

  const currentEval = evaluateVillaForCriteria(villa, {
    ...criteria,
    checkIn: resolved.checkIn,
    checkOut: resolved.checkOut,
    nights,
  });

  const currentAvailable = Boolean(currentEval?.evaluatedOffers.some((o) => o.isBookableForQuery));
  const currentTotalToman = currentEval?.winningOffer.pricing.realTotalToman ?? 0;

  const offsets = [-3, -2, -1, 1, 2, 3] as const;
  const shifts: DateShiftOption[] = [];

  for (const offset of offsets) {
    const candCheckIn = addDaysIso(resolved.checkIn, offset);
    // Strict past-date clamp: never suggest dates before todayIso.
    if (diffDaysIso(todayIso, candCheckIn) < 0) continue;

    const candLastNight = addDaysIso(candCheckIn, nights - 1);
    if (diffDaysIso(candLastNight, lastCalendarDate) < 0) continue;

    const candCheckOut = addDaysIso(candCheckIn, nights);
    const candDates = Array.from({ length: nights }, (_, i) => addDaysIso(candCheckIn, i));
    const hasPeak = villa.offers.some((o) =>
      candDates.some((iso) => o.dailyCalendar?.[iso]?.dayKind === 'peak'),
    );
    const dayType = inferWindowDayType(candDates, hasPeak);

    const candEval = evaluateVillaForCriteria(villa, {
      ...criteria,
      checkIn: candCheckIn,
      checkOut: candCheckOut,
      nights,
      dayType,
      isWeekend: dayType !== 'weekday',
    });
    if (!candEval) continue;

    const candBookable = candEval.evaluatedOffers.some((o) => o.isBookableForQuery);
    if (!candBookable) continue;

    const candTotal = candEval.winningOffer.pricing.realTotalToman;
    const solvesUnavailability = !currentAvailable;
    const savingToman = currentTotalToman > 0 ? Math.max(0, currentTotalToman - candTotal) : 0;
    const savingPct =
      currentTotalToman > 0 ? Math.round((savingToman / currentTotalToman) * 100) : 0;

    if (!solvesUnavailability && savingToman < 1_000_000 && savingPct < 10) {
      continue;
    }

    shifts.push({
      offsetDays: offset,
      checkIn: candCheckIn,
      checkOut: candCheckOut,
      nights,
      dayType,
      jalaliRangeLabel: formatJalaliRangeFa(candCheckIn, candCheckOut),
      realTotalToman: candTotal,
      winningPlatform: candEval.winningOffer.platform,
      savingToman,
      savingPct,
      solvesUnavailability,
    });
  }

  shifts.sort((a, b) => {
    if (a.solvesUnavailability !== b.solvesUnavailability) {
      return a.solvesUnavailability ? -1 : 1;
    }
    if (a.savingToman !== b.savingToman) return b.savingToman - a.savingToman;
    return Math.abs(a.offsetDays) - Math.abs(b.offsetDays);
  });

  return {
    publicId: villa.publicId,
    currentCheckIn: resolved.checkIn,
    currentCheckOut: resolved.checkOut,
    currentTotalToman,
    currentAvailable,
    bestShift: shifts[0] ?? null,
    alternatives: shifts.slice(0, 3),
  };
}
