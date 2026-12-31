import { describe, expect, it } from 'vitest';

import type {
  CanonicalVillaRecord,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';
import {
  evaluateVillaEvidence,
  extractNonDuplicateEvidenceTerms,
} from '#modules/catalog/domain/evidence-matcher.js';

function makeVillaWithClaims(overrides: Partial<CanonicalVillaRecord> = {}): CanonicalVillaRecord {
  return {
    publicId: 'canonical:ev_001',
    canonicalTitle: 'ویلای نمونه شواهد',
    subregion: 'کردان',
    microLocation: 'کردان، کوهسار',
    bedrooms: 2,
    buildingAreaSqm: 190,
    landAreaSqm: 500,
    photos: [],
    bayesianRating: 4.6,
    mergedReviewsCount: 22,
    dinoMatchScore: 0.95,
    doubleBookingRisk: false,
    doubleBookingRiskLevel: 'none',
    centroidLat: 35.94,
    centroidLng: 50.82,
    footprintAreaSqm: 400_000,
    uncertaintyReductionPct: 50,
    distanceToFreewayM: 900,
    intersectsUnpavedOsmWay: false,
    footprintGeoJson: {
      type: 'Polygon',
      coordinates: [
        [
          [50.81, 35.93],
          [50.83, 35.93],
          [50.83, 35.95],
          [50.81, 35.93],
        ],
      ],
    },
    claims: {
      power_water_stability: {
        status: 'verified',
        score: 0.72,
        summary: 'فشار آب عالی و برق پایدار',
        quotes: [
          {
            quote: 'فشار آب گرم حمام عالی بود و منبع ذخیره کامل کار می‌کرد',
            platform: 'jajiga',
            ageDays: 14,
            stance: 1,
          },
        ],
      },
      mobile_signal_4g: {
        status: 'verified',
        score: 0.8,
        summary: 'اینترنت فیبر و ۴G عالی',
        quotes: [
          {
            quote: 'وای‌فای ثابت فیبر و 4G هر دو اپراتور برای میتینگ آنلاین عالی بود',
            platform: 'otaghak',
            ageDays: 10,
            stance: 1,
          },
        ],
      },
    },
    homeTruths: ['به دلیل قوانین شهرک نگهبانی‌دار، پخش موسیقی در فضای باز پس از ساعت ۲۳ مجاز نیست.'],
    offers: [],
    ...overrides,
  };
}

const BASE_CRITERIA: VillaSearchCriteria = {
  guests: 4,
  nights: 2,
  isWeekend: true,
  sortMode: 'smart',
  requireVerifiedWarmPool: false,
  requireAsphaltRoad: false,
  requireSignal4g: false,
  requireNoStairs: false,
};

describe('evidence-matcher', () => {
  it('never produces duplicate chips when a structural guard already covers the concept', () => {
    const terms = extractNonDuplicateEvidenceTerms('استخر آبگرم و بدون پله و فشار آب خوب', {
      requireVerifiedWarmPool: true,
      requireAsphaltRoad: false,
      requireSignal4g: false,
      requireNoStairs: true,
    });

    expect(terms).toContain('برق و فشار آب پایدار');
    expect(terms).not.toContain('همکف بدون پله');
    expect(terms).not.toContain('تصفیه زلال و دمای واقعی استخر');
  });

  it('boosts and highlights positive review quotes without rejecting villas lacking a mention', () => {
    const withQuote = makeVillaWithClaims();
    const withoutQuote = makeVillaWithClaims({ claims: {}, homeTruths: [] });

    const criteria: VillaSearchCriteria = {
      ...BASE_CRITERIA,
      evidenceTerms: ['برق و فشار آب پایدار'],
    };

    const resWith = evaluateVillaEvidence(withQuote, criteria);
    const resWithout = evaluateVillaEvidence(withoutQuote, criteria);

    expect(resWith.hardRejected).toBe(false);
    expect(resWith.scoreBoost).toBeGreaterThan(0);
    expect(resWith.highlight?.quote).toContain('فشار آب گرم حمام');
    expect(resWith.highlight?.platform).toBe('jajiga');

    // Absence of a mention NEVER hard-rejects the villa!
    expect(resWithout.hardRejected).toBe(false);
    expect(resWithout.scoreBoost).toBe(0);
    expect(resWithout.highlight).toBeNull();
  });

  it('hard-rejects ONLY when an explicit contradiction exists in homeTruths or negative quotes', () => {
    const restrictedMusicVilla = makeVillaWithClaims();
    const evalRes = evaluateVillaEvidence(restrictedMusicVilla, {
      ...BASE_CRITERIA,
      evidenceTerms: ['بدون محدودیت صدا/موزیک'],
    });

    expect(evalRes.hardRejected).toBe(true);
    expect(evalRes.highlight).toBeNull();
  });
});
