import { describe, expect, it } from 'vitest';

import {
  buildVillaFeatureCollection,
  buildVillaIntersectionGeoJson,
} from '#modules/geo/domain/geojson-rfc7946.builder.js';

describe('RFC 7946 GeoJSON builders', () => {
  it('builds a valid FeatureCollection of canonical villa centroids and arbitrage properties', () => {
    const fc = buildVillaFeatureCollection([
      {
        publicId: 'canonical:arkan',
        canonicalTitle: 'ویلا آرکان',
        subregion: 'سهیلیه',
        centroidLat: 35.874,
        centroidLng: 50.818,
        winningTotalToman: 17_010_000,
        winningPlatform: 'jajiga',
        arbitrageSavingPct: 18,
        doubleBookingRisk: false,
        matchScore: 94,
      },
    ]);

    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry).toEqual({
      type: 'Point',
      coordinates: [50.818, 35.874],
    });
    expect(fc.features[0].properties.arbitrageSavingPct).toBe(18);
  });

  it('builds multi-circle obfuscation polygons alongside the narrowed PostGIS intersection polygon', () => {
    const result = buildVillaIntersectionGeoJson({
      publicId: 'canonical:arkan',
      centroidLat: 35.874,
      centroidLng: 50.818,
      footprintAreaSqm: 210_000,
      uncertaintyReductionPct: 82,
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
      circles: [
        { platform: 'jajiga', lat: 35.874, lng: 50.818, radiusM: 850 },
        { platform: 'jabama', lat: 35.876, lng: 50.821, radiusM: 950 },
      ],
    });

    expect(result.type).toBe('FeatureCollection');
    const roles = result.features.map((f) => f.properties.layerRole);
    expect(roles).toContain('intersection_footprint');
    expect(roles.filter((r) => r === 'obfuscation_circle')).toHaveLength(2);
  });
});
