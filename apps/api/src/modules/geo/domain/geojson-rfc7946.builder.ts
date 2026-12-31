import { createHash } from 'node:crypto';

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
  doubleBookingRiskLevel: 'none' | 'watch' | 'high';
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

const EARTH_RADIUS_M = 6_378_137;

/**
 * Computes a deterministic privacy-preserving display coordinate (320m–480m offset)
 * so the public map pin never exposes the narrowed ST_Intersection centroid.
 * Keeps host privacy intact and prevents OTA anti-disintermediation conflicts.
 */
export function computePrivacySafePin(
  publicId: string,
  centroidLat: number,
  centroidLng: number,
): { lat: number; lng: number } {
  const digest = createHash('sha256').update(`torob-villa:pin:${publicId}`).digest();
  const angleRad = ((digest[0] ?? 0) / 255) * 2 * Math.PI;
  const distanceM = 320 + ((digest[1] ?? 0) / 255) * 160;

  const latRad = (centroidLat * Math.PI) / 180;
  const dLat = ((distanceM * Math.sin(angleRad)) / EARTH_RADIUS_M) * (180 / Math.PI);
  const dLng =
    ((distanceM * Math.cos(angleRad)) / (EARTH_RADIUS_M * Math.max(0.2, Math.cos(latRad)))) *
    (180 / Math.PI);

  return {
    lat: Number((centroidLat + dLat).toFixed(5)),
    lng: Number((centroidLng + dLng).toFixed(5)),
  };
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
  const latRad = (centerLat * Math.PI) / 180;
  const dLat = (radiusMeters / EARTH_RADIUS_M) * (180 / Math.PI);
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

/**
 * Returns a single partner-safe approximate neighborhood zone (>= 750m radius)
 * centered on the privacy-offset pin. The exact ST_Intersection geometry stays
 * strictly internal to the backend indexing pipeline (entity resolution & road audit).
 */
export function buildApproximateZoneGeoJson(input: {
  publicId: string;
  centroidLat: number;
  centroidLng: number;
  minRadiusM?: number;
}): GeoJsonFeatureCollection<
  GeoJsonPolygon,
  {
    layerRole: 'approximate_zone';
    radiusM: number;
    privacyProtected: true;
    privacyNote: string;
  }
> {
  const safePin = computePrivacySafePin(input.publicId, input.centroidLat, input.centroidLng);
  const radiusM = Math.max(750, input.minRadiusM ?? 800);

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: `${input.publicId}:approximate_zone`,
        geometry: {
          type: 'Polygon',
          coordinates: [geodesicCircleRing(safePin.lng, safePin.lat, radiusM)],
        },
        properties: {
          layerRole: 'approximate_zone',
          radiusM,
          privacyProtected: true,
          privacyNote:
            'محدوده تقریبی محله برای حفظ حریم میزبان و قوانین پلتفرم‌ها؛ آدرس دقیق پس از رزرو نهایی ارسال می‌شود.',
        },
      },
    ],
  };
}
