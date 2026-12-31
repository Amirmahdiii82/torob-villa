import { describe, expect, it } from 'vitest';

import { addDaysIso } from '#modules/catalog/domain/calendar-date.util.js';
import {
  computeCalendarMatrix,
  computeVillaDateShifts,
} from '#modules/catalog/domain/calendar-intelligence.js';
import type {
  CanonicalVillaRecord,
  DailyCalendarEntry,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';

function makeCalendar(
  startIso: string,
  days: number,
  rateFn: (idx: number, iso: string) => Partial<DailyCalendarEntry>,
): Record<string, DailyCalendarEntry> {
  const out: Record<string, DailyCalendarEntry> = {};
  for (let i = 0; i < days; i++) {
    const iso = addDaysIso(startIso, i);
    const custom = rateFn(i, iso);
    out[iso] = {
      priceToman: custom.priceToman ?? 5_000_000,
      available: custom.available ?? true,
      minStay: custom.minStay ?? 1,
      dayKind: custom.dayKind ?? 'weekday',
      lastMinuteDiscountPct: custom.lastMinuteDiscountPct ?? 0,
    };
  }
  return out;
}

function makeVilla(cal: Record<string, DailyCalendarEntry>): CanonicalVillaRecord {
  return {
    publicId: 'canonical:test_001',
    canonicalTitle: 'ویلای تست تقویم',
    subregion: 'سهیلیه',
    microLocation: 'سهیلیه، لشگرآباد',
    bedrooms: 2,
    buildingAreaSqm: 180,
    landAreaSqm: 600,
    photos: ['/villas/villa_001.webp'],
    bayesianRating: 4.7,
    mergedReviewsCount: 30,
    dinoMatchScore: 0.96,
    doubleBookingRisk: false,
    doubleBookingRiskLevel: 'none',
    centroidLat: 35.876,
    centroidLng: 50.817,
    footprintAreaSqm: 500_000,
    uncertaintyReductionPct: 50,
    distanceToFreewayM: 1200,
    intersectsUnpavedOsmWay: false,
    footprintGeoJson: {
      type: 'Polygon',
      coordinates: [
        [
          [50.81, 35.87],
          [50.82, 35.87],
          [50.82, 35.88],
          [50.81, 35.87],
        ],
      ],
    },
    claims: {},
    homeTruths: [],
    offers: [
      {
        platform: 'jabama',
        platformOfferId: 'jabama:100',
        rawTitle: 'تست',
        url: 'https://www.jabama.com/stay/villa-100',
        advertisedBaseNightToman: 4_000_000,
        weekdayNightToman: 4_000_000,
        weekendNightToman: 8_000_000,
        multiNightDiscountPct: 0,
        baseCapacity: 4,
        maxCapacity: 10,
        extraGuestFeeToman: 1_000_000,
        childFreeAgeLimit: 3,
        guestFeePct: 7.5,
        complaintWindowHours: 2,
        weekendAvailable: true,
        dailyCalendar: cal,
        obfuscatedLat: 35.876,
        obfuscatedLng: 50.817,
        obfuscationRadiusM: 600,
      },
    ],
  };
}

const BASE_CRITERIA: VillaSearchCriteria = {
  guests: 4,
  adults: 4,
  childrenUnder5: 0,
  nights: 2,
  isWeekend: true,
  sortMode: 'smart',
  requireVerifiedWarmPool: false,
  requireAsphaltRoad: false,
  requireSignal4g: false,
  requireNoStairs: false,
};

describe('calendar-intelligence', () => {
  it('computes all-in nightly prices with extra guests and commissions (no drip pricing)', () => {
    const start = '2026-12-31';
    const cal = makeCalendar(start, 20, (idx) => ({
      priceToman: idx % 7 === 0 || idx % 7 === 1 ? 8_000_000 : 4_000_000,
      dayKind: idx % 7 === 0 || idx % 7 === 1 ? 'weekend' : 'weekday',
    }));
    const villa = makeVilla(cal);

    const for4 = computeCalendarMatrix([villa], BASE_CRITERIA, {
      startDate: start,
      calendarDays: 20,
      todayIso: start,
    });
    const for6 = computeCalendarMatrix(
      [villa],
      { ...BASE_CRITERIA, guests: 6, adults: 6 },
      { startDate: start, calendarDays: 20, todayIso: start },
    );

    // Day 2 is weekday 4M base; with 7.5% fee for 4 guests = 4.3M; for 6 guests (+2M extra) * 1.075 = 6.45M
    expect(for4.days[2].minNightAllInToman).toBe(4_300_000);
    expect(for6.days[2].minNightAllInToman).toBe(6_450_000);
    expect(for4.hasMeaningfulSpread).toBe(true);
    expect(for4.days[2].tier).toBe('cheap');
    expect(for4.days[0].tier).toBe('peak');
    expect(for4.flexibleWindows.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps all calendar tiers neutral when 35-day spread is below 15%', () => {
    const start = '2026-12-31';
    const cal = makeCalendar(start, 14, (idx) => ({
      priceToman: 5_000_000 + (idx % 2 === 0 ? 0 : 400_000), // 8% spread only
    }));
    const villa = makeVilla(cal);

    const matrix = computeCalendarMatrix([villa], BASE_CRITERIA, {
      startDate: start,
      calendarDays: 14,
      todayIso: start,
    });

    expect(matrix.hasMeaningfulSpread).toBe(false);
    expect(matrix.spreadPct).toBeLessThan(15);
    expect(matrix.days.every((d) => d.tier === 'neutral')).toBe(true);
  });

  it('clamps negative Date-Shift offsets strictly to >= todayIso and detects savings', () => {
    const start = '2026-12-31'; // Thu
    const cal = makeCalendar(start, 20, (idx) => ({
      // Thu/Fri (idx 0,1) = 8M; Sat..Wed (idx 2..6) = 4M
      priceToman: idx % 7 === 0 || idx % 7 === 1 ? 8_000_000 : 4_000_000,
      dayKind: idx % 7 === 0 || idx % 7 === 1 ? 'weekend' : 'weekday',
    }));
    const villa = makeVilla(cal);

    const shifts = computeVillaDateShifts(
      villa,
      { ...BASE_CRITERIA, checkIn: start, checkOut: addDaysIso(start, 2), nights: 2 },
      { startDate: start, calendarDays: 20, todayIso: start },
    );

    expect(shifts.bestShift).not.toBeNull();
    // Every suggested shift must be >= todayIso (no negative offsets into the past!)
    expect(shifts.alternatives.every((s) => s.checkIn >= start)).toBe(true);
    expect(shifts.bestShift!.savingToman).toBeGreaterThanOrEqual(4_000_000);
    expect(shifts.bestShift!.savingPct).toBeGreaterThanOrEqual(25);
  });
});
