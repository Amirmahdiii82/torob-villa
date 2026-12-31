import { describe, expect, it } from 'vitest';

import {
  buildApproximateZoneGeoJson,
  buildVillaFeatureCollection,
  computePrivacySafePin,
} from '#modules/geo/domain/geojson-rfc7946.builder.js';

describe('RFC 7946 GeoJSON builders (partner-safe privacy)', () => {
  it('offsets public map pins deterministically away from exact intersection centroid', () => {
    const pin1 = computePrivacySafePin('canonical:arkan', 35.874, 50.818);
    const pin2 = computePrivacySafePin('canonical:arkan', 35.874, 50.818);
    expect(pin1).toEqual(pin2);
    expect(pin1.lat !== 35.874 || pin1.lng !== 50.818).toBe(true);

    const fc = buildVillaFeatureCollection([
      {
        publicId: 'canonical:arkan',
        canonicalTitle: 'ویلا آرکان',
        subregion: 'سهیلیه',
        centroidLat: pin1.lat,
        centroidLng: pin1.lng,
        winningTotalToman: 17_010_000,
        winningPlatform: 'jajiga',
        arbitrageSavingPct: 18,
        doubleBookingRisk: false,
        doubleBookingRiskLevel: 'none',
        matchScore: 94,
      },
    ]);

    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry).toEqual({
      type: 'Point',
      coordinates: [pin1.lng, pin1.lat],
    });
  });

  it('returns ONLY a single partner-safe approximate neighborhood zone (never exposing narrowed intersection polygons)', () => {
    const result = buildApproximateZoneGeoJson({
      publicId: 'canonical:arkan',
      centroidLat: 35.874,
      centroidLng: 50.818,
      minRadiusM: 800,
    });

    expect(result.type).toBe('FeatureCollection');
    expect(result.features).toHaveLength(1);
    expect(result.features[0].properties.layerRole).toBe('approximate_zone');
    expect(result.features[0].properties.privacyProtected).toBe(true);
    expect(result.features[0].properties.radiusM).toBeGreaterThanOrEqual(750);
  });
});
