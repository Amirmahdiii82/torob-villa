import type { GeoJsonPolygon, PlatformId } from '#modules/catalog/domain/catalog.types.js';

export interface VillaMapSummary {
  publicId: string;
  canonicalTitle: string;
  subregion: string;
  centroidLat: number;
  centroidLng: number;
  winningTotalToman: number;
  winningPlatform: PlatformId;
  arbitrageSavingPct: number;
  doubleBookingRisk: boolean;
  matchScore: number;
}

export interface GeoJsonFeature<G, P> {
  type: 'Feature';
  id?: string;
  geometry: G;
  properties: P;
}

export interface GeoJsonFeatureCollection<G, P> {
  type: 'FeatureCollection';
  features: Array<GeoJsonFeature<G, P>>;
}

export function buildVillaFeatureCollection(
  villas: readonly VillaMapSummary[],
): GeoJsonFeatureCollection<{ type: 'Point'; coordinates: [number, number] }, VillaMapSummary> {
  return {
    type: 'FeatureCollection',
    features: villas.map((v) => ({
      type: 'Feature',
      id: v.publicId,
      geometry: {
        type: 'Point',
        coordinates: [v.centroidLng, v.centroidLat],
      },
      properties: v,
    })),
  };
}

function geodesicCircleRing(
  centerLng: number,
  centerLat: number,
  radiusMeters: number,
  steps = 48,
): number[][] {
  const earthRadiusM = 6_378_137;
  const latRad = (centerLat * Math.PI) / 180;
  const dLat = (radiusMeters / earthRadiusM) * (180 / Math.PI);
  const dLng = dLat / Math.cos(latRad);

  const ring: number[][] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    ring.push([
      Number((centerLng + dLng * Math.cos(theta)).toFixed(6)),
      Number((centerLat + dLat * Math.sin(theta)).toFixed(6)),
    ]);
  }
  return ring;
}

export function buildVillaIntersectionGeoJson(input: {
  publicId: string;
  centroidLat: number;
  centroidLng: number;
  footprintAreaSqm: number;
  uncertaintyReductionPct: number;
  footprintGeoJson: GeoJsonPolygon;
  circles: ReadonlyArray<{ platform: PlatformId; lat: number; lng: number; radiusM: number }>;
}): GeoJsonFeatureCollection<
  GeoJsonPolygon,
  {
    layerRole: 'obfuscation_circle' | 'intersection_footprint';
    platform?: PlatformId;
    radiusM?: number;
    footprintAreaSqm?: number;
    uncertaintyReductionPct?: number;
  }
> {
  const circleFeatures = input.circles.map((c) => ({
    type: 'Feature' as const,
    id: `${input.publicId}:circle:${c.platform}`,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [geodesicCircleRing(c.lng, c.lat, c.radiusM)],
    },
    properties: {
      layerRole: 'obfuscation_circle' as const,
      platform: c.platform,
      radiusM: c.radiusM,
    },
  }));

  const footprintFeature = {
    type: 'Feature' as const,
    id: `${input.publicId}:intersection`,
    geometry: input.footprintGeoJson,
    properties: {
      layerRole: 'intersection_footprint' as const,
      footprintAreaSqm: input.footprintAreaSqm,
      uncertaintyReductionPct: input.uncertaintyReductionPct,
    },
  };

  return {
    type: 'FeatureCollection',
    features: [...circleFeatures, footprintFeature],
  };
}
