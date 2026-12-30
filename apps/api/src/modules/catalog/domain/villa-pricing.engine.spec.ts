import { describe, expect, it } from 'vitest';

import { calculateRealOfferPrice } from '#modules/catalog/domain/villa-pricing.engine.js';
import type { PlatformOfferRecord } from '#modules/catalog/domain/catalog.types.js';

const baseOffer: PlatformOfferRecord = {
  platform: 'jabama',
  platformOfferId: 'jabama:609589',
  rawTitle: 'باغ ویلا سهیلیه',
  url: 'https://www.jabama.com/stay/villa-609589',
  advertisedBaseNightToman: 3_900_000,
  weekdayNightToman: 3_900_000,
  weekendNightToman: 6_630_000,
  multiNightDiscountPct: 0,
  baseCapacity: 2,
  maxCapacity: 12,
  extraGuestFeeToman: 1_000_000,
  guestFeePct: 7.5,
  complaintWindowHours: 2,
  weekendAvailable: true,
  obfuscatedLat: 35.896,
  obfuscatedLng: 50.73,
  obfuscationRadiusM: 950,
};

describe('calculateRealOfferPrice', () => {
  it('exposes bait base-capacity pricing trap with weekend surge, extra guests, and guest fee', () => {
    const trap = calculateRealOfferPrice(baseOffer, {
      guests: 6,
      nights: 2,
      isWeekend: true,
    });

    // 2 nights * 6.63M = 13.26M + (4 extra * 1M * 2 nights = 8M) = 21.26M; +7.5% fee = 22.8545M
    expect(trap.extraGuestsCount).toBe(4);
    expect(trap.extraGuestCostToman).toBe(8_000_000);
    expect(trap.guestCommissionToman).toBe(1_594_500);
    expect(trap.realTotalToman).toBe(22_854_500);
    expect(trap.priceShockPct).toBeGreaterThan(190);
  });

  it('charges zero extra guest fee when guests <= baseCapacity and applies multi-night discount', () => {
    const honestJajiga: PlatformOfferRecord = {
      ...baseOffer,
      platform: 'jajiga',
      platformOfferId: 'jajiga:3177239',
      advertisedBaseNightToman: 5_500_000,
      weekdayNightToman: 5_500_000,
      weekendNightToman: 9_450_000,
      multiNightDiscountPct: 10,
      baseCapacity: 6,
      extraGuestFeeToman: 450_000,
      guestFeePct: 0,
      complaintWindowHours: 20,
    };

    const breakdown = calculateRealOfferPrice(honestJajiga, {
      guests: 4,
      nights: 2,
      isWeekend: true,
    });

    expect(breakdown.extraGuestsCount).toBe(0);
    expect(breakdown.extraGuestCostToman).toBe(0);
    expect(breakdown.guestCommissionToman).toBe(0);
    expect(breakdown.realTotalToman).toBe(17_010_000);

    // Boundary: guests === baseCapacity still charges 0 extra, and 1-night stay skips multi-night discount.
    const singleNightAtBase = calculateRealOfferPrice(honestJajiga, {
      guests: 6,
      nights: 1,
      isWeekend: true,
    });
    expect(singleNightAtBase.extraGuestsCount).toBe(0);
    expect(singleNightAtBase.extraGuestCostToman).toBe(0);
    expect(singleNightAtBase.realTotalToman).toBe(9_450_000);
  });
});
