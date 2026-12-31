import { Injectable } from '@nestjs/common';

import {
  computeCalendarMatrix,
  computeVillaDateShifts,
} from '#modules/catalog/domain/calendar-intelligence.js';
import type {
  CalendarMatrixResponse,
  CanonicalVillaRecord,
  FlexibleDatePattern,
  VillaDateShiftsResponse,
  VillaSearchCriteria,
} from '#modules/catalog/domain/catalog.types.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';

interface CacheEntry {
  value: Omit<CalendarMatrixResponse, 'cacheHit'>;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 128;

/**
 * Provides memoized 35-day all-in calendar pricing & flexible date windows with an in-memory LRU cache.
 * At nationwide scale (80k+ villas), this contract swaps transparently to pre-aggregated Redis hashes
 * updated by the offline indexer without changing any client or controller interface.
 */
@Injectable()
export class CatalogCalendarService {
  private readonly matrixCache = new Map<string, CacheEntry>();

  constructor(private readonly store: CatalogStoreService) {}

  getCalendarMatrix(
    criteria: VillaSearchCriteria,
    pattern: FlexibleDatePattern = 'any',
  ): CalendarMatrixResponse {
    const window = this.store.getCalendarWindow();
    const cacheKey = this.buildMatrixCacheKey(criteria, pattern, window.todayIso);
    const now = Date.now();

    const cached = this.matrixCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      // Refresh LRU recency
      this.matrixCache.delete(cacheKey);
      this.matrixCache.set(cacheKey, cached);
      return { ...cached.value, cacheHit: true };
    }

    const computed = computeCalendarMatrix(this.store.getAllVillas(), criteria, {
      startDate: window.startDate,
      calendarDays: window.days,
      pattern,
      todayIso: window.todayIso,
    });

    if (this.matrixCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.matrixCache.keys().next().value;
      if (oldestKey) this.matrixCache.delete(oldestKey);
    }
    this.matrixCache.set(cacheKey, {
      value: computed,
      expiresAt: now + CACHE_TTL_MS,
    });

    return { ...computed, cacheHit: false };
  }

  getVillaDateShifts(
    villa: CanonicalVillaRecord,
    criteria: VillaSearchCriteria,
  ): VillaDateShiftsResponse {
    const window = this.store.getCalendarWindow();
    return computeVillaDateShifts(villa, criteria, {
      startDate: window.startDate,
      calendarDays: window.days,
      todayIso: window.todayIso,
    });
  }

  private buildMatrixCacheKey(
    criteria: VillaSearchCriteria,
    pattern: FlexibleDatePattern,
    todayIso: string,
  ): string {
    return JSON.stringify({
      todayIso,
      pattern,
      guests: criteria.guests,
      adults: criteria.adults ?? null,
      childrenUnder5: criteria.childrenUnder5 ?? 0,
      nights: criteria.nights,
      subregion: criteria.subregion ?? null,
      bbox: criteria.bbox ?? null,
      maxBudgetToman: criteria.maxBudgetToman ?? null,
      propertyType: criteria.propertyType ?? null,
      minBedrooms: criteria.minBedrooms ?? null,
      onlyInstantBook: Boolean(criteria.onlyInstantBook),
      onlyVerifiedSafe: Boolean(criteria.onlyVerifiedSafe),
      requireVerifiedWarmPool: Boolean(criteria.requireVerifiedWarmPool),
      requireAsphaltRoad: Boolean(criteria.requireAsphaltRoad),
      requireSignal4g: Boolean(criteria.requireSignal4g),
      requireNoStairs: Boolean(criteria.requireNoStairs),
      amenities: [...(criteria.amenities ?? [])].sort(),
    });
  }
}
