import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Injectable } from '@nestjs/common';

import { loadAppConfig } from '#config/env.config.js';
import type { CanonicalVillaRecord } from '#modules/catalog/domain/catalog.types.js';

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
  sampleVillasExported: number;
  sampleOffersExported: number;
  entityResolutionPrecision: number;
  entityResolutionRecall: number;
  spatialBlockingReductionPct: number;
}

export interface SnapshotPayload {
  generatedAt: string;
  corridor: string;
  crs: { storage: string; metricProjection: string };
  osmSource: string;
  osmWaysCount: number;
  pipelineMetrics: PipelineMetrics;
  villas: CanonicalVillaRecord[];
}

@Injectable()
export class CatalogStoreService {
  private readonly snapshot: SnapshotPayload;
  private readonly osmCorridor: Record<string, unknown>;

  constructor() {
    const config = loadAppConfig();
    const snapshotAbs = resolveDataFile(config.SNAPSHOT_PATH);
    const osmAbs = resolveDataFile(config.OSM_CORRIDOR_PATH);

    this.snapshot = JSON.parse(readFileSync(snapshotAbs, 'utf-8')) as SnapshotPayload;
    this.osmCorridor = JSON.parse(readFileSync(osmAbs, 'utf-8')) as Record<string, unknown>;
  }

  getAllVillas(): readonly CanonicalVillaRecord[] {
    return this.snapshot.villas;
  }

  findByPublicId(publicId: string): CanonicalVillaRecord | undefined {
    return this.snapshot.villas.find((v) => v.publicId === publicId);
  }

  getPipelineSummary() {
    return {
      generatedAt: this.snapshot.generatedAt,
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
