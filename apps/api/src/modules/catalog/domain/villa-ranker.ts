import { resolveStayDateWindow } from '#modules/catalog/domain/calendar-date.util.js';
import type {
  CanonicalVillaRecord,
  DoubleBookingRiskLevel,
  EvaluatedOffer,
  PlatformId,
  RankedVilla,
  SubregionStat,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';
import { evaluateVillaEvidence } from '#modules/catalog/domain/evidence-matcher.js';
import {
  calculateRealOfferPrice,
  resolveGuestBreakdown,
} from '#modules/catalog/domain/villa-pricing.engine.js';
import { computePrivacySafePin } from '#modules/geo/domain/geojson-rfc7946.builder.js';

const PLATFORM_LABELS_FA: Record<PlatformId, string> = {
  jajiga: 'جاجیگا',
  otaghak: 'اتاقک',
  jabama: 'جاباما',
  shab: 'شب',
};

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function toFaDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => FA_DIGITS[Number(d)] ?? d);
}

function isInsideBbox(lng: number, lat: number, bbox?: [number, number, number, number]): boolean {
  if (!bbox) return true;
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
}

function resolveRiskLevel(villa: CanonicalVillaRecord): DoubleBookingRiskLevel {
  if (villa.doubleBookingRiskLevel) return villa.doubleBookingRiskLevel;
  return villa.doubleBookingRisk ? 'high' : 'none';
}

function scoreClaimRequirement(
  villa: CanonicalVillaRecord,
  aspect: string,
  required: boolean,
  reward: number,
  contradictPenalty: number,
): number {
  if (!required) return 0;
  const claim = villa.claims[aspect];
  if (!claim) return -Math.round(contradictPenalty * 0.4);
  if (claim.status === 'verified') return reward;
  if (claim.status === 'contradicted') return -contradictPenalty;
  if (claim.status === 'conflict') return -Math.round(contradictPenalty * 0.35);
  return -Math.round(contradictPenalty * 0.25);
}

function isClaimContradicted(villa: CanonicalVillaRecord, aspect: string): boolean {
  return villa.claims[aspect]?.status === 'contradicted';
}

function buildTradeoffNote(
  winner: EvaluatedOffer,
  bookableOffers: readonly EvaluatedOffer[],
): string | null {
  if (bookableOffers.length < 2) return null;

  // Surface price-vs-safety tradeoff if cheapest offer has short complaint window or strict cancellation
  // while another bookable offer within 12% has much stronger protection or instant booking.
  const saferAlternative = bookableOffers.find(
    (o) =>
      o.platform !== winner.platform &&
      o.pricing.realTotalToman <= Math.round(winner.pricing.realTotalToman * 1.12) &&
      ((o.complaintWindowHours >= 18 && winner.complaintWindowHours <= 2) ||
        (Boolean(o.isInstantBook) && !winner.isInstantBook)),
  );

  if (!saferAlternative) return null;

  const diffToman = saferAlternative.pricing.realTotalToman - winner.pricing.realTotalToman;
  const diffM = toFaDigits((diffToman / 1_000_000).toFixed(1).replace('.', '٫'));
  const altName = PLATFORM_LABELS_FA[saferAlternative.platform];

  if (saferAlternative.complaintWindowHours >= 18 && winner.complaintWindowHours <= 2) {
    return `معاوضه قیمت و امنیت: ${PLATFORM_LABELS_FA[winner.platform]} ارزان‌تر است (مهلت شکایت ${toFaDigits(winner.complaintWindowHours)} ساعت)، اما ${altName} با ${diffM} میلیون اختلاف، مهلت شکایت تا ۱۰ صبح فردا دارد.`;
  }
  return `معاوضه سرعت رزرو: ${altName} با ${diffM} میلیون اختلاف، «رزرو فوری بدون معطلی تایید میزبان» ارائه می‌دهد.`;
}

function buildGroundedExplanation(
  villa: CanonicalVillaRecord,
  winner: EvaluatedOffer,
  savingToman: number,
  riskLevel: DoubleBookingRiskLevel,
): string {
  const parts: string[] = [];
  if (savingToman >= 400_000) {
    const million = toFaDigits((savingToman / 1_000_000).toFixed(1).replace('.', '٫'));
    parts.push(
      `${million} میلیون ارزان‌تر در ${PLATFORM_LABELS_FA[winner.platform]} (کارمزد ${toFaDigits(winner.guestFeePct)}٪)`,
    );
  }
  if (winner.pricing.lastMinuteDiscountToman > 0) {
    parts.push('شامل تخفیف لحظه‌آخری این تاریخ');
  }
  if (winner.pricing.freeChildrenCount > 0) {
    parts.push(`${toFaDigits(winner.pricing.freeChildrenCount)} کودک زیر ۵ سال رایگان`);
  } else if (winner.pricing.extraGuestsCount === 0) {
    parts.push(`ظرفیت پایه ${toFaDigits(winner.baseCapacity)} نفر بدون هزینه نفر اضافه`);
  } else {
    parts.push(`با احتساب هزینه ${toFaDigits(winner.pricing.extraGuestsCount)} نفر اضافه`);
  }
  if (winner.isInstantBook) {
    parts.push('رزرو فوری');
  }
  if (villa.claims.pool_temp?.status === 'verified') {
    parts.push('گرمای استخر تاییدشده در نظرات اخیر');
  }
  if (riskLevel === 'high') {
    parts.push('هشدار ریسک بالای اختلاف تقویم در این تاریخ');
  } else if (riskLevel === 'watch') {
    parts.push('نیازمند استعلام تقویم در این تاریخ');
  }
  return parts.join(' • ');
}

export function buildSearchAdvisorSummary(
  villas: readonly RankedVilla[],
  criteria: VillaSearchCriteria,
): string | null {
  const top = villas[0];
  if (!top) return null;
  const { totalGuests } = resolveGuestBreakdown(criteria);
  const resolved = resolveStayDateWindow(criteria);
  const platformFa = PLATFORM_LABELS_FA[top.winningOffer.platform];
  const totalM = toFaDigits(
    (top.winningOffer.pricing.realTotalToman / 1_000_000).toFixed(1).replace('.', '٫'),
  );
  const perPersonM = toFaDigits(
    (top.winningOffer.pricing.perPersonToman / 1_000_000).toFixed(1).replace('.', '٫'),
  );
  const savingPart =
    top.arbitrageSavingToman >= 400_000
      ? ` (${toFaDigits((top.arbitrageSavingToman / 1_000_000).toFixed(1).replace('.', '٫'))} میلیون ارزان‌تر از گران‌ترین سایت)`
      : '';
  return `بهترین انتخاب برای ${resolved.jalaliRangeLabel} (${toFaDigits(totalGuests)} نفر): «${top.canonicalTitle}» در ${platformFa} با جمع واقعی ${totalM} میلیون تومان — سهم هر نفر ${perPersonM} میلیون${savingPart}.`;
}

export function evaluateVillaForCriteria(
  villa: CanonicalVillaRecord,
  criteria: VillaSearchCriteria,
): RankedVilla | null {
  const { totalGuests } = resolveGuestBreakdown(criteria);

  const eligibleOffers = villa.offers.filter((offer) => totalGuests <= offer.maxCapacity);
  if (eligibleOffers.length === 0) return null;

  // Step 1: Evaluate exact date-indexed pricing & availability for each platform offer.
  const pricedOffers = eligibleOffers.map((offer) => {
    const pricing = calculateRealOfferPrice(offer, criteria);
    const isAvailableForQuery = pricing.allNightsAvailable;
    const isBookableForQuery = isAvailableForQuery && pricing.minStaySatisfied;
    return { offer, pricing, isAvailableForQuery, isBookableForQuery };
  });

  // Step 2: Dynamically assess double-booking risk for THIS exact [checkIn, checkOut) date window!
  const openForDates = pricedOffers.filter((x) => x.isAvailableForQuery);
  const closedForDates = pricedOffers.filter((x) => !x.isAvailableForQuery);
  const rangeLabel = pricedOffers[0]?.pricing.jalaliRangeLabel ?? '';

  let riskLevel: DoubleBookingRiskLevel = 'none';
  let doubleBookingDetail: string | null = null;

  if (openForDates.length > 0 && closedForDates.length > 0) {
    const closedNames = closedForDates.map((x) => PLATFORM_LABELS_FA[x.offer.platform]).join(' و ');
    const staleOpen = openForDates.filter((x) => (x.offer.calendarUpdatedDaysAgo ?? 0) >= 3);
    if (staleOpen.length > 0) {
      riskLevel = 'high';
      const worstDays = Math.max(...staleOpen.map((x) => x.offer.calendarUpdatedDaysAgo ?? 3));
      const staleNames = staleOpen.map((x) => PLATFORM_LABELS_FA[x.offer.platform]).join(' و ');
      doubleBookingDetail = `برای تاریخ ${rangeLabel} در ${closedNames} تکمیل است، اما تقویم ${staleNames} (${toFaDigits(worstDays)} روز پیش به‌روز شده) هنوز باز نمایش داده می‌شود؛ احتمال لغو میزبان بالاست—پیش از پرداخت استعلام بگیرید.`;
    } else {
      riskLevel = 'watch';
      const openNames = openForDates.map((x) => PLATFORM_LABELS_FA[x.offer.platform]).join(' و ');
      doubleBookingDetail = `برای تاریخ ${rangeLabel} در ${closedNames} تکمیل و در ${openNames} باز است (هر دو اخیراً به‌روزرسانی شده‌اند؛ احتمال سهمیه‌بندی تقویم وجود دارد—پیش از پرداخت تاییدیه بگیرید).`;
    }
  } else if (pricedOffers.length === 1) {
    riskLevel = resolveRiskLevel(villa);
    doubleBookingDetail = villa.doubleBookingDetail ?? null;
  }

  const hasClosedCounterpart = closedForDates.length > 0;
  const allOffers: EvaluatedOffer[] = pricedOffers.map(
    ({ offer, pricing, isAvailableForQuery, isBookableForQuery }) => {
      const isStaleRiskOffer =
        riskLevel === 'high' &&
        hasClosedCounterpart &&
        isAvailableForQuery &&
        (offer.calendarUpdatedDaysAgo ?? 0) >= 3;
      return {
        ...offer,
        isAvailableForQuery,
        isBookableForQuery,
        isStaleRiskOffer,
        pricing,
      };
    },
  );

  const bookable = allOffers
    .filter((o) => o.isBookableForQuery)
    .sort((a, b) => a.pricing.realTotalToman - b.pricing.realTotalToman);
  const nonBookable = allOffers
    .filter((o) => !o.isBookableForQuery)
    .sort((a, b) => a.pricing.realTotalToman - b.pricing.realTotalToman);
  const orderedOffers = [...bookable, ...nonBookable];

  const instantBookable = bookable.filter((o) => o.isInstantBook);
  const winningOffer =
    criteria.onlyInstantBook && instantBookable.length > 0
      ? instantBookable[0]
      : (bookable[0] ?? orderedOffers[0]);
  const highestOffer = bookable[bookable.length - 1] ?? winningOffer;

  const arbitrageSavingToman = Math.max(
    0,
    highestOffer.pricing.realTotalToman - winningOffer.pricing.realTotalToman,
  );
  const arbitrageSavingPct =
    highestOffer.pricing.realTotalToman > 0
      ? Math.round((arbitrageSavingToman / highestOffer.pricing.realTotalToman) * 100)
      : 0;

  let score = 68;
  score += Math.round((villa.bayesianRating - 4.45) * 18);

  if (bookable.length === 0) {
    score -= 35;
  }

  if (criteria.maxBudgetToman) {
    if (winningOffer.pricing.realTotalToman <= criteria.maxBudgetToman) {
      score += 10;
    } else {
      const excessRatio =
        (winningOffer.pricing.realTotalToman - criteria.maxBudgetToman) / criteria.maxBudgetToman;
      score -= Math.min(28, Math.round(excessRatio * 55));
    }
  }

  if (arbitrageSavingPct >= 10) score += 4;
  if (winningOffer.complaintWindowHours >= 18) score += 3;
  if (winningOffer.isInstantBook) score += 3;
  if (winningOffer.cancellationTier === 'flexible') score += 2;
  if (winningOffer.pricing.freeChildrenCount > 0) score += 3;

  score += scoreClaimRequirement(villa, 'pool_temp', criteria.requireVerifiedWarmPool, 9, 32);
  score += scoreClaimRequirement(villa, 'road_asphalt', criteria.requireAsphaltRoad, 6, 20);
  score += scoreClaimRequirement(villa, 'mobile_signal_4g', criteria.requireSignal4g, 9, 22);
  score += scoreClaimRequirement(villa, 'no_stairs_elderly', criteria.requireNoStairs, 12, 26);

  if (criteria.vibe && villa.vibeTags?.includes(criteria.vibe)) {
    score += 8;
  }
  if (criteria.amenities && criteria.amenities.length > 0) {
    const villaAmenities = new Set(villa.amenities ?? []);
    const matched = criteria.amenities.filter((a) => villaAmenities.has(a)).length;
    score += matched * 6 - (criteria.amenities.length - matched) * 5;
  }

  if (criteria.requireAsphaltRoad && villa.intersectsUnpavedOsmWay) score -= 8;
  if (riskLevel === 'high') score -= 24;
  else if (riskLevel === 'watch') score -= 8;
  if (winningOffer.pricing.priceShockPct > 120) score -= 12;

  const evidenceEval = evaluateVillaEvidence(villa, criteria);
  score += evidenceEval.scoreBoost;

  const baseCapacities = new Set(allOffers.map((o) => o.baseCapacity));
  const matchScore = Math.max(10, Math.min(99, score));

  return {
    ...villa,
    doubleBookingRisk: riskLevel !== 'none',
    doubleBookingRiskLevel: riskLevel,
    doubleBookingDetail,
    evaluatedOffers: orderedOffers,
    winningOffer,
    highestOffer,
    arbitrageSavingToman,
    arbitrageSavingPct,
    matchScore,
    whyRanked: buildGroundedExplanation(villa, winningOffer, arbitrageSavingToman, riskLevel),
    tradeoffNote: buildTradeoffNote(winningOffer, bookable),
    hasBaseCapacitySpread: baseCapacities.size > 1,
    evidenceHighlight: evidenceEval.highlight,
  };
}

function passesHardFilters(
  evaluated: RankedVilla,
  criteria: VillaSearchCriteria,
  options: {
    includeSubregionAndBbox?: boolean;
    relaxBudgetPct?: number;
    relaxAmenities?: boolean;
  } = {},
): boolean {
  const { includeSubregionAndBbox = true, relaxBudgetPct = 0, relaxAmenities = false } = options;

  if (includeSubregionAndBbox) {
    if (criteria.subregion && evaluated.subregion !== criteria.subregion) return false;
    if (criteria.bbox) {
      const safePin = computePrivacySafePin(
        evaluated.publicId,
        evaluated.centroidLat,
        evaluated.centroidLng,
      );
      if (!isInsideBbox(safePin.lng, safePin.lat, criteria.bbox)) return false;
    }
  }
  if (criteria.propertyType && evaluated.propertyType !== criteria.propertyType) return false;
  if (criteria.minBedrooms && evaluated.bedrooms < criteria.minBedrooms) return false;
  if (criteria.onlyVerifiedSafe && evaluated.doubleBookingRiskLevel === 'high') return false;

  const onlyAvailable = criteria.onlyAvailable ?? true;
  if (onlyAvailable && criteria.sortMode !== 'bait_trap') {
    const hasBookable = evaluated.evaluatedOffers.some((o) => o.isBookableForQuery);
    if (!hasBookable) return false;
  }

  if (criteria.onlyInstantBook) {
    const hasInstant = evaluated.evaluatedOffers.some(
      (o) => o.isBookableForQuery && o.isInstantBook,
    );
    if (!hasInstant) return false;
  }

  if (criteria.maxBudgetToman && criteria.sortMode !== 'bait_trap') {
    const budgetCeiling = Math.round(criteria.maxBudgetToman * (1 + relaxBudgetPct));
    if (evaluated.winningOffer.pricing.realTotalToman > budgetCeiling) return false;
  }

  if (criteria.sortMode !== 'bait_trap') {
    if (criteria.requireVerifiedWarmPool && isClaimContradicted(evaluated, 'pool_temp')) {
      return false;
    }
    if (criteria.requireAsphaltRoad && isClaimContradicted(evaluated, 'road_asphalt')) {
      return false;
    }
    if (criteria.requireSignal4g && isClaimContradicted(evaluated, 'mobile_signal_4g')) {
      return false;
    }
    if (criteria.requireNoStairs && isClaimContradicted(evaluated, 'no_stairs_elderly')) {
      return false;
    }
    if (criteria.evidenceTerms && criteria.evidenceTerms.length > 0) {
      // Hard-reject ONLY on explicit contradiction (stance < 0 or negative homeTruth).
      // Absence of a matching quote NEVER deletes a villa.
      const ev = evaluateVillaEvidence(evaluated, criteria);
      if (ev.hardRejected) return false;
    }
  }

  if (!relaxAmenities && criteria.amenities && criteria.amenities.length > 0) {
    const villaAmenities = new Set(evaluated.amenities ?? []);
    if (!criteria.amenities.every((a) => villaAmenities.has(a))) return false;
  }

  return true;
}

function sortRankedVillas(
  villas: RankedVilla[],
  sortMode: VillaSearchCriteria['sortMode'],
): RankedVilla[] {
  const sorted = [...villas];
  if (sortMode === 'lowest_real') {
    sorted.sort(
      (a, b) => a.winningOffer.pricing.realTotalToman - b.winningOffer.pricing.realTotalToman,
    );
  } else if (sortMode === 'bait_trap') {
    sorted.sort(
      (a, b) =>
        Math.min(...a.offers.map((o) => o.advertisedBaseNightToman)) -
        Math.min(...b.offers.map((o) => o.advertisedBaseNightToman)),
    );
  } else {
    sorted.sort((a, b) => b.matchScore - a.matchScore);
  }
  return sorted;
}

export function computeSubregionStats(
  villas: readonly CanonicalVillaRecord[],
  criteria: VillaSearchCriteria,
): SubregionStat[] {
  const buckets = new Map<string, number[]>();
  for (const villa of villas) {
    const evaluated = evaluateVillaForCriteria(villa, criteria);
    if (!evaluated) continue;
    if (!passesHardFilters(evaluated, criteria, { includeSubregionAndBbox: false })) continue;
    const list = buckets.get(villa.subregion) ?? [];
    list.push(evaluated.winningOffer.pricing.realTotalToman);
    buckets.set(villa.subregion, list);
  }

  return Array.from(buckets.entries()).map(([subregion, prices]) => ({
    subregion,
    count: prices.length,
    minTotalToman: Math.min(...prices),
    avgTotalToman: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
  }));
}

export function rankCanonicalVillasWithNearMatches(
  villas: readonly CanonicalVillaRecord[],
  criteria: VillaSearchCriteria,
): { villas: RankedVilla[]; nearMatches: RankedVilla[] } {
  const evaluatedAll: RankedVilla[] = [];
  for (const villa of villas) {
    const evaluated = evaluateVillaForCriteria(villa, criteria);
    if (evaluated) evaluatedAll.push(evaluated);
  }

  const strictMatches = evaluatedAll.filter((v) => passesHardFilters(v, criteria));
  const sortedStrict = sortRankedVillas(strictMatches, criteria.sortMode);

  if (sortedStrict.length >= 3 || criteria.sortMode === 'bait_trap') {
    return { villas: sortedStrict, nearMatches: [] };
  }

  const strictIds = new Set(sortedStrict.map((v) => v.publicId));
  const relaxedCandidates: RankedVilla[] = [];

  for (const candidate of evaluatedAll) {
    if (strictIds.has(candidate.publicId)) continue;
    if (
      !passesHardFilters(candidate, criteria, {
        includeSubregionAndBbox: true,
        relaxBudgetPct: 0.2,
        relaxAmenities: true,
      })
    ) {
      continue;
    }

    const reasons: string[] = [];
    if (
      criteria.maxBudgetToman &&
      candidate.winningOffer.pricing.realTotalToman > criteria.maxBudgetToman
    ) {
      const pct = Math.round(
        ((candidate.winningOffer.pricing.realTotalToman - criteria.maxBudgetToman) /
          criteria.maxBudgetToman) *
          100,
      );
      reasons.push(`${toFaDigits(pct)}٪ بالاتر از سقف بودجه`);
    }
    if (criteria.amenities && criteria.amenities.length > 0) {
      const villaAmenities = new Set(candidate.amenities ?? []);
      const missingCount = criteria.amenities.filter((a) => !villaAmenities.has(a)).length;
      if (missingCount > 0) {
        reasons.push(`فاقد ${toFaDigits(missingCount)} مورد از امکانات درخواستی`);
      }
    }

    relaxedCandidates.push({
      ...candidate,
      relaxReason: reasons.join(' • ') || 'گزینه نزدیک به فیلترهای شما',
    });
  }

  const nearMatches = sortRankedVillas(relaxedCandidates, criteria.sortMode).slice(0, 4);
  return { villas: sortedStrict, nearMatches };
}

export function rankCanonicalVillas(
  villas: readonly CanonicalVillaRecord[],
  criteria: VillaSearchCriteria,
): RankedVilla[] {
  return rankCanonicalVillasWithNearMatches(villas, criteria).villas;
}
