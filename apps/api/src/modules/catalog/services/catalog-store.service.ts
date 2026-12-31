import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Injectable } from '@nestjs/common';

import { loadAppConfig } from '#config/env.config.js';
import {
  addDaysIso,
  diffDaysIso,
  getTehranTodayIso,
  isValidIsoDate,
  nextWeekdayOnOrAfter,
} from '#modules/catalog/domain/calendar-date.util.js';
import type {
  CanonicalVillaRecord,
  DailyCalendarEntry,
} from '#modules/catalog/domain/catalog.types.js';

function resolveDataFile(configuredPath: string): string {
  const fromCwd = path.resolve(process.cwd(), configuredPath);
  if (existsSync(fromCwd)) return fromCwd;
  // Fallback when launched from monorepo root (e.g. `node apps/api/dist/main.js`).
  const apiRoot = path.resolve(import.meta.dirname, '../../../..');
  return path.resolve(apiRoot, configuredPath);
}

export interface PipelineMetrics {
  rawListingsCrawled: number;
  canonicalVillasMerged: number;
  verifiedLiveMatches?: number;
  sampleVillasExported: number;
  sampleOffersExported: number;
  entityResolutionPrecision: number;
  entityResolutionRecall: number;
  spatialBlockingReductionPct: number;
}

export interface SnapshotPayload {
  generatedAt: string;
  calendarStartDate?: string;
  calendarDays?: number;
  corridor: string;
  crs: { storage: string; metricProjection: string };
  osmSource: string;
  osmWaysCount: number;
  pipelineMetrics: PipelineMetrics;
  villas: CanonicalVillaRecord[];
}

/**
 * Keeps the 35-day rolling calendar aligned with the live server week (whole-week 7*k shift)
 * so Thursday/Friday alignment stays intact even if the snapshot was generated weeks earlier.
 */
function rebaseSnapshotCalendarToCurrentWeek(snapshot: SnapshotPayload): SnapshotPayload {
  const rawStart = snapshot.calendarStartDate;
  if (!isValidIsoDate(rawStart)) return snapshot;

  const todayIso = getTehranTodayIso();
  const diffDays = diffDaysIso(rawStart, todayIso);
  // Only rebase when the server date is outside the first week of the snapshot window.
  if (diffDays >= 0 && diffDays <= 6) return snapshot;

  const shiftDays = Math.floor(diffDays / 7) * 7;
  if (shiftDays === 0) return snapshot;

  const rebasedVillas = snapshot.villas.map((v) => ({
    ...v,
    offers: v.offers.map((o) => {
      if (!o.dailyCalendar) return o;
      const shifted: Record<string, DailyCalendarEntry> = {};
      for (const [iso, entry] of Object.entries(o.dailyCalendar)) {
        if (isValidIsoDate(iso)) {
          shifted[addDaysIso(iso, shiftDays)] = entry;
        }
      }
      return { ...o, dailyCalendar: shifted };
    }),
  }));

  return {
    ...snapshot,
    calendarStartDate: addDaysIso(rawStart, shiftDays),
    villas: rebasedVillas,
  };
}

@Injectable()
export class CatalogStoreService {
  private readonly snapshot: SnapshotPayload;
  private readonly osmCorridor: Record<string, unknown>;

  constructor() {
    const config = loadAppConfig();
    const snapshotAbs = resolveDataFile(config.SNAPSHOT_PATH);
    const osmAbs = resolveDataFile(config.OSM_CORRIDOR_PATH);

    const parsed = JSON.parse(readFileSync(snapshotAbs, 'utf-8')) as SnapshotPayload;
    this.snapshot = rebaseSnapshotCalendarToCurrentWeek(parsed);
    this.osmCorridor = JSON.parse(readFileSync(osmAbs, 'utf-8')) as Record<string, unknown>;
  }

  getAllVillas(): readonly CanonicalVillaRecord[] {
    return this.snapshot.villas;
  }

  findByPublicId(publicId: string): CanonicalVillaRecord | undefined {
    return this.snapshot.villas.find((v) => v.publicId === publicId);
  }

  getCalendarWindow() {
    const todayIso = getTehranTodayIso();
    const startDate = this.snapshot.calendarStartDate ?? todayIso;
    const days = this.snapshot.calendarDays ?? 35;
    const endDate = addDaysIso(startDate, days - 1);
    const upcomingWeekendCheckIn = nextWeekdayOnOrAfter(todayIso, 4);
    const upcomingWeekendCheckOut = addDaysIso(upcomingWeekendCheckIn, 2);

    return {
      todayIso,
      startDate,
      endDate,
      days,
      upcomingWeekendCheckIn,
      upcomingWeekendCheckOut,
    };
  }

  getPipelineSummary() {
    return {
      generatedAt: this.snapshot.generatedAt,
      calendarWindow: this.getCalendarWindow(),
      corridor: this.snapshot.corridor,
      crs: this.snapshot.crs,
      osmSource: this.snapshot.osmSource,
      osmWaysCount: this.snapshot.osmWaysCount,
      metrics: this.snapshot.pipelineMetrics,
    };
  }

  getOsmCorridorGeoJson(): Record<string, unknown> {
    return this.osmCorridor;
  }
}
