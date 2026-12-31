import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';
import maplibregl from 'maplibre-gl';
import { Protocol } from 'pmtiles';

import { buildTerritoryGeoJson, KORDAN_NEIGHBORHOODS } from '@/map/kordan-neighborhoods';

let pmtilesRegistered = false;
let rtlPluginRegistered = false;

export const CARTO_VOYAGER_STYLE = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
export const CARTO_DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

export const KORDAN_DEFAULT_CENTER: [number, number] = [50.794, 35.888];
export const KORDAN_DEFAULT_ZOOM = 11.2;

export const SUBREGION_CAMERA: Record<string, { center: [number, number]; zoom: number }> =
  Object.fromEntries(KORDAN_NEIGHBORHOODS.map((n) => [n.name, { center: n.center, zoom: n.zoom }]));

export const SUBREGION_LABELS: ReadonlyArray<{ name: string; lngLat: [number, number] }> =
  KORDAN_NEIGHBORHOODS.map((n) => ({ name: n.name, lngLat: n.center }));

export function ensurePmtilesProtocol(): void {
  if (pmtilesRegistered) return;
  const protocol = new Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);
  pmtilesRegistered = true;
}

export function ensurePersianRtlPlugin(): void {
  if (rtlPluginRegistered || typeof window === 'undefined') return;
  try {
    const status = maplibregl.getRTLTextPluginStatus();
    if (status === 'unavailable') {
      maplibregl.setRTLTextPlugin(`${window.location.origin}/mapbox-gl-rtl-text.min.js`, false);
    }
    rtlPluginRegistered = true;
  } catch {
    // Already registered.
  }
}

const PERSIAN_NAME_EXPR: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:fa'],
  [
    'case',
    ['has', 'name3'],
    ['concat', ['get', 'name'], ' ', ['get', 'name2'], ' ', ['get', 'name3']],
    ['has', 'name2'],
    ['concat', ['get', 'name'], ' ', ['get', 'name2']],
    ['get', 'name'],
  ],
];

export type MapLayerMode = 'map' | 'satellite';

const cachedStyles = new Map<string, StyleSpecification>();

/**
 * Muted light/night vector basemap and satellite fallback so price markers remain readable.
 */
export async function loadTorobAlborzStyle(
  isNight: boolean,
  layerMode: MapLayerMode = 'map',
): Promise<StyleSpecification | string> {
  const cacheKey = `${isNight ? 'night' : 'day'}:${layerMode}`;
  const cached = cachedStyles.get(cacheKey);
  if (cached) return structuredClone(cached);

  if (layerMode === 'satellite') {
    const satStyle: StyleSpecification = {
      version: 8,
      name: 'TorobVilla Satellite',
      sources: {
        'esri-imagery': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 18,
        },
      },
      layers: [
        {
          id: 'satellite-tiles',
          type: 'raster',
          source: 'esri-imagery',
          paint: {
            'raster-brightness-max': isNight ? 0.82 : 0.96,
            'raster-saturation': -0.08,
          },
        },
      ],
    };
    cachedStyles.set(cacheKey, satStyle);
    return structuredClone(satStyle);
  }

  const url = isNight ? CARTO_DARK_STYLE : CARTO_VOYAGER_STYLE;
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const style = (await res.json()) as StyleSpecification;

    for (const layer of style.layers) {
      const id = layer.id;

      // Strip noisy commercial POIs & house numbers so villa pins take visual priority
      if (
        id === 'housenumber' ||
        id.startsWith('poi') ||
        id.includes('shop') ||
        id.includes('amenity')
      ) {
        layer.layout = { ...(layer.layout ?? {}), visibility: 'none' };
        continue;
      }

      if (!isNight) {
        if (layer.type === 'background') {
          layer.paint = { ...(layer.paint ?? {}), 'background-color': '#F3F2EE' };
        } else if (layer.type === 'fill') {
          if (id.includes('water')) {
            layer.paint = { ...(layer.paint ?? {}), 'fill-color': '#C2DDEF' };
          } else if (id.includes('park') || id.includes('green')) {
            layer.paint = {
              ...(layer.paint ?? {}),
              'fill-color': '#D7ECD4',
              'fill-opacity': 0.9,
            };
          } else if (id.includes('landcover') || id.includes('wood') || id.includes('forest')) {
            layer.paint = {
              ...(layer.paint ?? {}),
              'fill-color': '#E3F0DF',
              'fill-opacity': 0.62,
            };
          } else if (id.includes('landuse') || id.includes('residential')) {
            layer.paint = {
              ...(layer.paint ?? {}),
              'fill-color': '#ECEBE5',
              'fill-opacity': 0.55,
            };
          } else if (id.includes('building')) {
            layer.paint = {
              ...(layer.paint ?? {}),
              'fill-color': '#E3E1DA',
              'fill-opacity': 0.68,
            };
          }
        } else if (layer.type === 'line') {
          if (id.includes('motorway') || id.includes('trunk')) {
            const isCase = id.includes('case') || id.includes('casing');
            layer.paint = {
              ...(layer.paint ?? {}),
              'line-color': isCase ? '#B7857E' : '#D5A29B',
            };
          } else if (id.includes('primary') || id.includes('secondary')) {
            const isCase = id.includes('case') || id.includes('casing');
            layer.paint = {
              ...(layer.paint ?? {}),
              'line-color': isCase ? '#D5D0C5' : '#FFFDF4',
            };
          } else if (
            id.includes('minor') ||
            id.includes('service') ||
            id.includes('street') ||
            id.includes('road')
          ) {
            layer.paint = {
              ...(layer.paint ?? {}),
              'line-color': '#FFFFFF',
            };
          } else if (id.includes('waterway')) {
            layer.paint = { ...(layer.paint ?? {}), 'line-color': '#A8CEE8' };
          }
        }
      }

      if (layer.type === 'symbol' && layer.layout && 'text-field' in layer.layout) {
        layer.layout = { ...layer.layout, 'text-field': PERSIAN_NAME_EXPR };
        layer.paint = {
          ...(layer.paint ?? {}),
          'text-color': isNight ? '#DCE4F0' : '#2F3640',
          'text-halo-color': isNight ? 'rgba(16, 20, 26, 0.92)' : 'rgba(255, 255, 255, 0.96)',
          'text-halo-width': 2.2,
        };
      }
    }

    cachedStyles.set(cacheKey, style);
    return structuredClone(style);
  } catch {
    return url;
  }
}

export function attachTorobOverlayLayers(
  map: maplibregl.Map,
  isNight: boolean,
  activeSubregion?: string,
  hoveredSubregion?: string | null,
): void {
  if (!map.getSource('kordan-neighborhoods')) {
    map.addSource('kordan-neighborhoods', {
      type: 'geojson',
      data: buildTerritoryGeoJson(activeSubregion, hoveredSubregion),
    });
  }

  if (!map.getLayer('neighborhoods-fill')) {
    map.addLayer({
      id: 'neighborhoods-fill',
      type: 'fill',
      source: 'kordan-neighborhoods',
      paint: {
        'fill-color': [
          'case',
          ['boolean', ['get', 'isActive'], false],
          isNight ? '#34D399' : '#0B6B46',
          isNight ? '#94A3B8' : '#171A21',
        ],
        'fill-opacity': [
          'case',
          ['boolean', ['get', 'isActive'], false],
          0.08,
          ['boolean', ['get', 'isHovered'], false],
          0.05,
          0.0,
        ],
      },
    });
  }

  if (!map.getLayer('neighborhoods-outline')) {
    map.addLayer({
      id: 'neighborhoods-outline',
      type: 'line',
      source: 'kordan-neighborhoods',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'case',
          ['boolean', ['get', 'isActive'], false],
          isNight ? '#34D399' : '#0B6B46',
          ['boolean', ['get', 'isHovered'], false],
          isNight ? '#94A3B8' : '#525C6B',
          'rgba(0, 0, 0, 0)',
        ],
        'line-width': [
          'case',
          ['boolean', ['get', 'isActive'], false],
          2.0,
          ['boolean', ['get', 'isHovered'], false],
          1.4,
          0,
        ],
        'line-dasharray': [3, 2],
      },
    });
  }

  if (!map.getSource('villa-approximate-zone')) {
    map.addSource('villa-approximate-zone', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
  }

  if (!map.getLayer('approximate-zone-fill')) {
    map.addLayer({
      id: 'approximate-zone-fill',
      type: 'fill',
      source: 'villa-approximate-zone',
      filter: ['==', ['get', 'layerRole'], 'approximate_zone'],
      paint: {
        'fill-color': isNight ? '#38bdf8' : '#0B6B46',
        'fill-opacity': 0.11,
      },
    });
  }

  if (!map.getLayer('approximate-zone-stroke')) {
    map.addLayer({
      id: 'approximate-zone-stroke',
      type: 'line',
      source: 'villa-approximate-zone',
      filter: ['==', ['get', 'layerRole'], 'approximate_zone'],
      paint: {
        'line-color': isNight ? '#38bdf8' : '#0B6B46',
        'line-width': 1.6,
        'line-dasharray': [4, 3],
        'line-opacity': 0.65,
      },
    });
  }
}

export function buildTorobVectorStyle(
  isNight: boolean,
  corridorGeoJson: GeoJSON.FeatureCollection,
): StyleSpecification {
  const palette = isNight
    ? {
        background: '#131820',
        river: '#1d4d6b',
        motorway: '#64748b',
        secondary: '#2d3b4e',
        local: '#212b38',
        unpaved: '#ef4454',
        circleStroke: '#94a3b8',
        footprintFill: '#ef4454',
        footprintStroke: '#ef4454',
      }
    : {
        background: '#F4F5F2',
        river: '#BDD9EC',
        motorway: '#7B8FA8',
        secondary: '#FFFFFF',
        local: '#E7EAE6',
        unpaved: '#d73948',
        circleStroke: '#64748b',
        footprintFill: '#d73948',
        footprintStroke: '#d73948',
      };

  return {
    version: 8,
    name: isNight ? 'TorobVilla Night Fallback' : 'TorobVilla Light Fallback',
    sources: {
      'osm-corridor': { type: 'geojson', data: corridorGeoJson },
      'villa-approximate-zone': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
    },
    layers: [
      { id: 'canvas-bg', type: 'background', paint: { 'background-color': palette.background } },
      {
        id: 'osm-river',
        type: 'line',
        source: 'osm-corridor',
        filter: ['==', ['get', 'waterway'], 'river'],
        paint: { 'line-color': palette.river, 'line-width': 5, 'line-opacity': 0.85 },
      },
      {
        id: 'osm-local-roads',
        type: 'line',
        source: 'osm-corridor',
        filter: ['in', ['get', 'highway'], ['literal', ['tertiary', 'residential', 'service']]],
        paint: { 'line-color': palette.local, 'line-width': 1.4 },
      },
      {
        id: 'osm-secondary-roads',
        type: 'line',
        source: 'osm-corridor',
        filter: ['in', ['get', 'highway'], ['literal', ['primary', 'secondary', 'trunk']]],
        paint: { 'line-color': palette.secondary, 'line-width': 2.6 },
      },
      {
        id: 'osm-motorway-core',
        type: 'line',
        source: 'osm-corridor',
        filter: ['==', ['get', 'highway'], 'motorway'],
        paint: { 'line-color': palette.motorway, 'line-width': 4.5 },
      },
      {
        id: 'osm-unpaved-tracks',
        type: 'line',
        source: 'osm-corridor',
        filter: ['in', ['get', 'highway'], ['literal', ['track', 'path']]],
        paint: {
          'line-color': palette.unpaved,
          'line-width': 1.3,
          'line-dasharray': [2, 2],
          'line-opacity': 0.45,
        },
      },
      {
        id: 'approximate-zone-fill',
        type: 'fill',
        source: 'villa-approximate-zone',
        filter: ['==', ['get', 'layerRole'], 'approximate_zone'],
        paint: { 'fill-color': palette.footprintFill, 'fill-opacity': 0.12 },
      },
      {
        id: 'approximate-zone-stroke',
        type: 'line',
        source: 'villa-approximate-zone',
        filter: ['==', ['get', 'layerRole'], 'approximate_zone'],
        paint: {
          'line-color': palette.footprintStroke,
          'line-width': 1.6,
          'line-dasharray': [4, 3],
        },
      },
    ],
  };
}
