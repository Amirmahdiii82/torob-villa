import type {
  CanonicalVillaRecord,
  EvaluatedOffer,
  PlatformId,
  RankedVilla,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';
import { calculateRealOfferPrice } from '#modules/catalog/domain/villa-pricing.engine.js';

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

function buildGroundedExplanation(
  villa: CanonicalVillaRecord,
  winner: EvaluatedOffer,
  savingToman: number,
): string {
  const parts: string[] = [];
  if (winner.pricing.extraGuestsCount === 0) {
    parts.push(`ظرفیت پایه واقعی ${toFaDigits(winner.baseCapacity)} نفر بدون جریمه نفر اضافه`);
  } else {
    parts.push(
      `احتساب شفاف ${toFaDigits(winner.pricing.extraGuestsCount)} نفر اضافه در جمع کل واقعی`,
    );
  }
  if (savingToman >= 500_000) {
    const million = toFaDigits((savingToman / 1_000_000).toFixed(2));
    const platformFa = PLATFORM_LABELS_FA[winner.platform];
    parts.push(
      `صرفه‌جویی ${million} میلیون تومانی در ${platformFa} (کارمزد ${toFaDigits(winner.guestFeePct)}٪)`,
    );
  }
  if (villa.claims.pool_temp?.status === 'verified') {
    parts.push('استخر آبگرم تاییدشده در نظرات اخیر');
  }
  if (villa.doubleBookingRisk) {
    parts.push('هشدار: تعارض تقویم بین دو پلتفرم');
  }
  return parts.join('؛ ') + '.';
}

export function rankCanonicalVillas(
  villas: readonly CanonicalVillaRecord[],
  criteria: VillaSearchCriteria,
): RankedVilla[] {
  const filtered = villas.filter((v) => {
    if (criteria.subregion && v.subregion !== criteria.subregion) return false;
    if (!isInsideBbox(v.centroidLng, v.centroidLat, criteria.bbox)) return false;
    return v.offers.some((o) => criteria.guests <= o.maxCapacity);
  });

  const evaluated: RankedVilla[] = filtered.map((villa) => {
    const allOffers: EvaluatedOffer[] = villa.offers
      .filter((offer) => criteria.guests <= offer.maxCapacity)
      .map((offer) => ({
        ...offer,
        isAvailableForQuery: !criteria.isWeekend || offer.weekendAvailable,
        pricing: calculateRealOfferPrice(offer, criteria),
      }));

    const available = allOffers
      .filter((o) => o.isAvailableForQuery)
      .sort((a, b) => a.pricing.realTotalToman - b.pricing.realTotalToman);
    const unavailable = allOffers.filter((o) => !o.isAvailableForQuery);
    const orderedOffers = [...available, ...unavailable];

    const winningOffer = available[0] ?? orderedOffers[0];
    const highestOffer = available[available.length - 1] ?? winningOffer;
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

    if (criteria.maxBudgetToman) {
      if (winningOffer.pricing.realTotalToman <= criteria.maxBudgetToman) {
        score += 10;
      } else {
        const excessRatio =
          (winningOffer.pricing.realTotalToman - criteria.maxBudgetToman) / criteria.maxBudgetToman;
        score -= Math.min(24, Math.round(excessRatio * 55));
      }
    }

    if (arbitrageSavingPct >= 10) score += 4;
    if (winningOffer.complaintWindowHours >= 18) score += 3;

    score += scoreClaimRequirement(villa, 'pool_temp', criteria.requireVerifiedWarmPool, 9, 32);
    score += scoreClaimRequirement(villa, 'road_asphalt', criteria.requireAsphaltRoad, 6, 20);
    score += scoreClaimRequirement(villa, 'mobile_signal_4g', criteria.requireSignal4g, 9, 22);
    score += scoreClaimRequirement(villa, 'no_stairs_elderly', criteria.requireNoStairs, 12, 26);

    if (criteria.requireAsphaltRoad && villa.intersectsUnpavedOsmWay) {
      score -= 8;
    }
    if (villa.doubleBookingRisk) {
      score -= 22;
    }
    if (winningOffer.pricing.priceShockPct > 120) {
      score -= 12;
    }

    const matchScore = Math.max(10, Math.min(99, score));
    return {
      ...villa,
      evaluatedOffers: orderedOffers,
      winningOffer,
      highestOffer,
      arbitrageSavingToman,
      arbitrageSavingPct,
      matchScore,
      whyRanked: buildGroundedExplanation(villa, winningOffer, arbitrageSavingToman),
    };
  });

  if (criteria.sortMode === 'lowest_real') {
    evaluated.sort(
      (a, b) => a.winningOffer.pricing.realTotalToman - b.winningOffer.pricing.realTotalToman,
    );
  } else if (criteria.sortMode === 'bait_trap') {
    evaluated.sort(
      (a, b) =>
        Math.min(...a.offers.map((o) => o.advertisedBaseNightToman)) -
        Math.min(...b.offers.map((o) => o.advertisedBaseNightToman)),
    );
  } else {
    evaluated.sort((a, b) => b.matchScore - a.matchScore);
  }

  return evaluated;
}
