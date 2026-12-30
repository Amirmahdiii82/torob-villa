import { describe, expect, it } from 'vitest';

import { rankCanonicalVillas } from '#modules/catalog/domain/villa-ranker.js';
import type {
  CanonicalVillaRecord,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';

function makeVilla(overrides: Partial<CanonicalVillaRecord>): CanonicalVillaRecord {
  return {
    publicId: 'canonical:kordan_default',
    canonicalTitle: 'ویلا نمونه کردان',
    subregion: 'سهیلیه',
    microLocation: 'سهیلیه، لشگرآباد',
    bedrooms: 3,
    buildingAreaSqm: 250,
    landAreaSqm: 1000,
    photos: ['https://example.com/1.jpg'],
    bayesianRating: 4.78,
    mergedReviewsCount: 54,
    dinoMatchScore: 0.93,
    doubleBookingRisk: false,
    centroidLat: 35.874,
    centroidLng: 50.818,
    footprintAreaSqm: 210_000,
    uncertaintyReductionPct: 82,
    distanceToFreewayM: 2800,
    intersectsUnpavedOsmWay: false,
    footprintGeoJson: {
      type: 'Polygon',
      coordinates: [
        [
          [50.815, 35.872],
          [50.821, 35.872],
          [50.821, 35.876],
          [50.815, 35.876],
          [50.815, 35.872],
        ],
      ],
    },
    claims: {
      pool_temp: { status: 'verified', score: 0.72, summary: 'آبگرم تاییدشده', quotes: [] },
      road_asphalt: { status: 'verified', score: 0.6, summary: 'آسفالت کامل', quotes: [] },
      power_water_stability: { status: 'verified', score: 0.5, summary: 'پایدار', quotes: [] },
      mobile_signal_4g: { status: 'verified', score: 0.65, summary: '4G کامل', quotes: [] },
      no_stairs_elderly: { status: 'unverified', score: 0, summary: 'دوبلکس', quotes: [] },
    },
    homeTruths: ['دوبلکس دارای ۱۲ پله است'],
    offers: [
      {
        platform: 'jajiga',
        platformOfferId: 'jajiga:1',
        rawTitle: 'ویلا آرکان',
        url: 'https://jajiga.com/room/1',
        advertisedBaseNightToman: 5_500_000,
        weekdayNightToman: 5_500_000,
        weekendNightToman: 9_450_000,
        multiNightDiscountPct: 10,
        baseCapacity: 6,
        maxCapacity: 14,
        extraGuestFeeToman: 450_000,
        guestFeePct: 0,
        complaintWindowHours: 20,
        weekendAvailable: true,
        obfuscatedLat: 35.874,
        obfuscatedLng: 50.818,
        obfuscationRadiusM: 850,
      },
      {
        platform: 'jabama',
        platformOfferId: 'jabama:2',
        rawTitle: 'ویلا آرکان',
        url: 'https://jabama.com/stay/2',
        advertisedBaseNightToman: 5_800_000,
        weekdayNightToman: 5_800_000,
        weekendNightToman: 9_700_000,
        multiNightDiscountPct: 0,
        baseCapacity: 6,
        maxCapacity: 14,
        extraGuestFeeToman: 450_000,
        guestFeePct: 7.5,
        complaintWindowHours: 2,
        weekendAvailable: true,
        obfuscatedLat: 35.876,
        obfuscatedLng: 50.82,
        obfuscationRadiusM: 950,
      },
    ],
    ...overrides,
  };
}

describe('rankCanonicalVillas', () => {
  const criteria: VillaSearchCriteria = {
    guests: 6,
    nights: 2,
    isWeekend: true,
    maxBudgetToman: 19_000_000,
    sortMode: 'smart',
    requireVerifiedWarmPool: true,
    requireAsphaltRoad: true,
    requireSignal4g: false,
    requireNoStairs: false,
  };

  it('ranks verified honest villa above bait-price villa with contradicted pool and double-booking risk', () => {
    const honest = makeVilla({ publicId: 'honest-arkan' });
    const bait = makeVilla({
      publicId: 'bait-sorkhab',
      doubleBookingRisk: true,
      claims: {
        ...honest.claims,
        pool_temp: { status: 'contradicted', score: -0.45, summary: 'آب سرد بود', quotes: [] },
      },
      offers: [
        {
          ...honest.offers[1],
          platformOfferId: 'jabama:trap',
          advertisedBaseNightToman: 3_900_000,
          weekendNightToman: 6_630_000,
          baseCapacity: 2,
          extraGuestFeeToman: 1_000_000,
        },
      ],
    });

    const smartRanked = rankCanonicalVillas([bait, honest], criteria);
    expect(smartRanked[0].publicId).toBe('honest-arkan');
    expect(smartRanked[0].arbitrageSavingToman).toBeGreaterThan(3_000_000);
    expect(smartRanked[0].matchScore).toBeGreaterThan(smartRanked[1].matchScore);

    const baitSorted = rankCanonicalVillas([honest, bait], {
      ...criteria,
      sortMode: 'bait_trap',
    });
    expect(baitSorted[0].publicId).toBe('bait-sorkhab');
    expect(smartRanked[0].whyRanked).toContain('جاجیگا');
    expect(smartRanked[0].whyRanked).not.toContain('jajiga');
  });

  it('enforces maxCapacity and marks weekend-full offers available during midweek searches', () => {
    const smallVilla = makeVilla({
      publicId: 'small-8-max',
      offers: [
        {
          ...makeVilla({}).offers[0],
          maxCapacity: 8,
          weekendAvailable: false,
        },
      ],
    });
    const largeVilla = makeVilla({ publicId: 'large-14-max' });

    const forTwelve = rankCanonicalVillas([smallVilla, largeVilla], {
      ...criteria,
      guests: 12,
    });
    expect(forTwelve.map((v) => v.publicId)).toEqual(['large-14-max']);

    const midweekSmall = rankCanonicalVillas([smallVilla], {
      ...criteria,
      guests: 4,
      isWeekend: false,
    });
    expect(midweekSmall[0].evaluatedOffers[0].isAvailableForQuery).toBe(true);
  });
});
