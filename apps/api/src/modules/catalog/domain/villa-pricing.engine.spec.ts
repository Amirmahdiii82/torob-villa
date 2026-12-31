import { describe, expect, it } from 'vitest';

import type { PlatformOfferRecord } from '#modules/catalog/domain/catalog.types.js';
import { calculateRealOfferPrice } from '#modules/catalog/domain/villa-pricing.engine.js';

const baseOffer: PlatformOfferRecord = {
  platform: 'jabama',
  platformOfferId: 'jabama:609589',
  rawTitle: 'باغ ویلا سهیلیه',
  url: 'https://www.jabama.com/stay/villa-609589',
  advertisedBaseNightToman: 3_900_000,
  weekdayNightToman: 3_900_000,
  weekendNightToman: 6_630_000,
  peakNightToman: 9_000_000,
  multiNightDiscountPct: 0,
  platformPromoDiscountPct: 0,
  baseCapacity: 2,
  maxCapacity: 12,
  extraGuestFeeToman: 1_000_000,
  childFreeAgeLimit: 3,
  guestFeePct: 7.5,
  complaintWindowHours: 2,
  minStayWeekday: 1,
  minStayWeekend: 1,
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
    expect(trap.perPersonToman).toBe(Math.round(22_854_500 / 6));
    expect(trap.priceShockPct).toBeGreaterThan(190);
  });

  it('applies multi-night discount on weekday or 3+ night stays, NOT on high-demand 2-night weekends', () => {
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
      childFreeAgeLimit: 5,
      guestFeePct: 0,
      complaintWindowHours: 20,
      minStayWeekend: 2,
    };

    // 2-night weekend: no host multi-night discount on Thu/Fri peak demand
    const twoNightWknd = calculateRealOfferPrice(honestJajiga, {
      guests: 4,
      nights: 2,
      isWeekend: true,
    });
    expect(twoNightWknd.multiNightDiscountToman).toBe(0);
    expect(twoNightWknd.realTotalToman).toBe(18_900_000);
    expect(twoNightWknd.minStaySatisfied).toBe(true);

    // 2-night weekday: eligible for 10% multi-night discount
    const twoNightWkday = calculateRealOfferPrice(honestJajiga, {
      guests: 4,
      nights: 2,
      isWeekend: false,
      dayType: 'weekday',
    });
    expect(twoNightWkday.multiNightDiscountToman).toBe(1_100_000);
    expect(twoNightWkday.realTotalToman).toBe(9_900_000);

    // 1-night weekend fails minStayWeekend=2
    const oneNightWknd = calculateRealOfferPrice(honestJajiga, {
      guests: 6,
      nights: 1,
      isWeekend: true,
    });
    expect(oneNightWknd.minStaySatisfied).toBe(false);
    expect(oneNightWknd.minStayRequired).toBe(2);
  });

  it('computes mixed weekday+weekend and peak holiday rates accurately', () => {
    const mixed = calculateRealOfferPrice(baseOffer, {
      guests: 2,
      nights: 3,
      isWeekend: true,
      dayType: 'mixed',
    });
    // 1 weekday (3.9M) + 2 weekend (13.26M) = 17.16M; +7.5% fee
    expect(mixed.nightBreakdown).toEqual({ weekdayNights: 1, weekendNights: 2, peakNights: 0 });
    expect(mixed.staySubtotalToman).toBe(17_160_000);

    const peak = calculateRealOfferPrice(baseOffer, {
      guests: 2,
      nights: 2,
      isWeekend: true,
      dayType: 'peak',
    });
    expect(peak.nightBreakdown).toEqual({ weekdayNights: 0, weekendNights: 0, peakNights: 2 });
    expect(peak.staySubtotalToman).toBe(18_000_000);
  });

  it('creates real cross-platform arbitrage from Iranian child-age policies (under 5 free on Shab/Jajiga vs under 3 on Otaghak/Jabama)', () => {
    const shabOffer: PlatformOfferRecord = {
      ...baseOffer,
      platform: 'shab',
      platformOfferId: 'shab:1',
      baseCapacity: 4,
      extraGuestFeeToman: 600_000,
      childFreeAgeLimit: 5,
      guestFeePct: 5,
    };
    const otaghakOffer: PlatformOfferRecord = {
      ...shabOffer,
      platform: 'otaghak',
      platformOfferId: 'otaghak:1',
      childFreeAgeLimit: 3,
    };

    const query = { guests: 6, adults: 4, childrenUnder5: 2, nights: 2, isWeekend: true };
    const shabPrice = calculateRealOfferPrice(shabOffer, query);
    const otaghakPrice = calculateRealOfferPrice(otaghakOffer, query);

    expect(shabPrice.freeChildrenCount).toBe(2);
    expect(shabPrice.extraGuestsCount).toBe(0);
    expect(otaghakPrice.freeChildrenCount).toBe(0);
    expect(otaghakPrice.extraGuestsCount).toBe(2);
    expect(shabPrice.realTotalToman).toBeLessThan(otaghakPrice.realTotalToman);
  });

  it('sums exact night-by-night rates and last-minute discounts from dailyCalendar when checkIn/checkOut are provided', () => {
    const calendarOffer: PlatformOfferRecord = {
      ...baseOffer,
      platform: 'jajiga',
      platformOfferId: 'jajiga:cal-1',
      baseCapacity: 4,
      guestFeePct: 0,
      dailyCalendar: {
        '2026-12-31': {
          priceToman: 9_000_000,
          available: true,
          minStay: 2,
          dayKind: 'weekend',
          lastMinuteDiscountPct: 10,
        },
        '2027-01-01': {
          priceToman: 8_400_000,
          available: true,
          minStay: 2,
          dayKind: 'weekend',
          lastMinuteDiscountPct: 0,
        },
      },
    };

    const result = calculateRealOfferPrice(calendarOffer, {
      guests: 4,
      nights: 2,
      isWeekend: true,
      checkIn: '2026-12-31',
      checkOut: '2027-01-02',
    });

    expect(result.pricingSource).toBe('daily_calendar');
    expect(result.nightlyBreakdown).toHaveLength(2);
    expect(result.lastMinuteDiscountToman).toBe(900_000);
    // 9M + 8.4M = 17.4M - 0.9M last-minute = 16.5M
    expect(result.staySubtotalToman).toBe(16_500_000);
    expect(result.realTotalToman).toBe(16_500_000);
    expect(result.allNightsAvailable).toBe(true);
    expect(result.checkIn).toBe('2026-12-31');
    expect(result.checkOut).toBe('2027-01-02');
  });
});
