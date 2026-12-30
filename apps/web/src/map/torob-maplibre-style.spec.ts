import { describe, expect, it } from 'vitest';

import { buildTorobVectorStyle, SUBREGION_LABELS } from '@/map/torob-maplibre-style';

describe('buildTorobVectorStyle', () => {
  const emptyFc: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

  it('includes paved local streets, unpaved surfaces, and intersection layers in Light and Night themes', () => {
    const light = buildTorobVectorStyle(false, emptyFc);
    const night = buildTorobVectorStyle(true, emptyFc);

    const layerIds = light.layers.map((l) => l.id);
    expect(layerIds).toContain('osm-local-roads');
    expect(layerIds).toContain('osm-unpaved-tracks');
    expect(layerIds).toContain('obfuscation-circles-outline');
    expect(layerIds).toContain('intersection-footprint-fill');

    expect(light.name).toContain('Light');
    expect(night.name).toContain('Night');
    expect(SUBREGION_LABELS.map((l) => l.name)).toContain('کردان');
    expect(SUBREGION_LABELS.map((l) => l.name)).toContain('سهیلیه');
  });
});
