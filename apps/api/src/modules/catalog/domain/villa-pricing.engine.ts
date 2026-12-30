import type {
  PlatformOfferRecord,
  PriceBreakdown,
  StayQuery,
} from '#modules/catalog/domain/catalog.types.js';

export function calculateRealOfferPrice(
  offer: PlatformOfferRecord,
  query: StayQuery,
): PriceBreakdown {
  const nights = Math.max(1, query.nights);
  const guests = Math.max(1, query.guests);
  const nightRateToman = query.isWeekend ? offer.weekendNightToman : offer.weekdayNightToman;
  const discountFactor = 1 - Math.max(0, offer.multiNightDiscountPct) / 100;
  const staySubtotalToman = Math.round(nightRateToman * nights * discountFactor);

  const extraGuestsCount = Math.max(0, guests - offer.baseCapacity);
  const extraGuestCostToman = extraGuestsCount * offer.extraGuestFeeToman * nights;
  const preCommission = staySubtotalToman + extraGuestCostToman;
  const guestCommissionToman = Math.round(preCommission * (offer.guestFeePct / 100));
  const realTotalToman = preCommission + guestCommissionToman;

  const advertisedTotalToman = Math.max(1, offer.advertisedBaseNightToman * nights);
  const priceShockPct = Math.round(
    ((realTotalToman - advertisedTotalToman) / advertisedTotalToman) * 100,
  );

  return {
    nightRateToman,
    staySubtotalToman,
    extraGuestsCount,
    extraGuestCostToman,
    guestCommissionToman,
    realTotalToman,
    advertisedTotalToman,
    priceShockPct,
    torobPayInstallmentToman: Math.round(realTotalToman / 4),
  };
}
