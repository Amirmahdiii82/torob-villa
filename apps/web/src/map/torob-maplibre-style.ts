import type { StyleSpecification } from 'maplibre-gl';
import maplibregl from 'maplibre-gl';
import { Protocol } from 'pmtiles';

let pmtilesRegistered = false;

export function ensurePmtilesProtocol(): void {
  if (pmtilesRegistered) return;
  const protocol = new Protocol();
  maplibregl.addProtocol('pmtiles', protocol.tile);
  pmtilesRegistered = true;
}

export const KORDAN_DEFAULT_CENTER: [number, number] = [50.805, 35.885];
export const KORDAN_DEFAULT_ZOOM = 11.4;

export const SUBREGION_CAMERA: Record<string, { center: [number, number]; zoom: number }> = {
  کردان: { center: [50.821, 35.938], zoom: 13.0 },
  سهیلیه: { center: [50.816, 35.873], zoom: 13.0 },
  چهارباغ: { center: [50.851, 35.852], zoom: 13.0 },
  تهراندشت: { center: [50.731, 35.896], zoom: 13.0 },
  رامجین: { center: [50.768, 35.836], zoom: 13.0 },
};

export const SUBREGION_LABELS: ReadonlyArray<{ name: string; lngLat: [number, number] }> = [
  { name: 'کردان', lngLat: [50.826, 35.943] },
  { name: 'سهیلیه', lngLat: [50.822, 35.878] },
  { name: 'چهارباغ', lngLat: [50.857, 35.849] },
  { name: 'تهراندشت', lngLat: [50.728, 35.902] },
  { name: 'رامجین', lngLat: [50.765, 35.833] },
];

/**
 * Self-contained MapLibre GL v5 WebGL style backed by real OpenStreetMap GeoJSON ways
 * from Overpass/PostGIS so the map runs at 60fps in Iran with zero external API keys
 * or third-party tile failures.
 */
export function buildTorobVectorStyle(
  isNight: boolean,
  corridorGeoJson: GeoJSON.FeatureCollection,
): StyleSpecification {
  const palette = isNight
    ? {
        background: '#0F172B',
        river: '#163A52',
        motorwayCasing: '#334155',
        motorway: '#475569',
        secondary: '#263445',
        local: '#1E293B',
        unpaved: '#FF5762',
        circleStroke: '#60A5FA',
        footprintFill: '#60A5FA',
        footprintStroke: '#FF5762',
      }
    : {
        background: '#F1F5F9',
        river: '#93C5FD',
        motorwayCasing: '#94A3B8',
        motorway: '#FFFFFF',
        secondary: '#CBD5E1',
        local: '#DCE3EC',
        unpaved: '#CD2A39',
        circleStroke: '#3468CC',
        footprintFill: '#3468CC',
        footprintStroke: '#CD2A39',
      };

  return {
    version: 8,
    name: isNight ? 'TorobVilla Night GIS' : 'TorobVilla Light GIS',
    sources: {
      'osm-corridor': {
        type: 'geojson',
        data: corridorGeoJson,
      },
      'villa-intersection': {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      },
    },
    layers: [
      {
        id: 'canvas-bg',
        type: 'background',
        paint: { 'background-color': palette.background },
      },
      {
        id: 'osm-river',
        type: 'line',
        source: 'osm-corridor',
        filter: ['==', ['get', 'waterway'], 'river'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': palette.river, 'line-width': 5, 'line-opacity': 0.85 },
      },
      {
        id: 'osm-local-roads',
        type: 'line',
        source: 'osm-corridor',
        filter: [
          'all',
          [
            'in',
            ['get', 'highway'],
            [
              'literal',
              [
                'tertiary',
                'tertiary_link',
                'unclassified',
                'residential',
                'service',
                'primary_link',
                'secondary_link',
              ],
            ],
          ],
          [
            '!',
            [
              'in',
              ['get', 'surface'],
              [
                'literal',
                ['unpaved', 'gravel', 'fine_gravel', 'dirt', 'ground', 'earth', 'sand', 'mud'],
              ],
            ],
          ],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': palette.local, 'line-width': 1.3 },
      },
      {
        id: 'osm-secondary-roads',
        type: 'line',
        source: 'osm-corridor',
        filter: ['in', ['get', 'highway'], ['literal', ['primary', 'secondary', 'trunk']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': palette.secondary, 'line-width': 2.4 },
      },
      {
        id: 'osm-motorway-casing',
        type: 'line',
        source: 'osm-corridor',
        filter: ['==', ['get', 'highway'], 'motorway'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': palette.motorwayCasing, 'line-width': 7 },
      },
      {
        id: 'osm-motorway-core',
        type: 'line',
        source: 'osm-corridor',
        filter: ['==', ['get', 'highway'], 'motorway'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': palette.motorway, 'line-width': 4 },
      },
      {
        id: 'osm-unpaved-tracks',
        type: 'line',
        source: 'osm-corridor',
        filter: [
          'any',
          ['in', ['get', 'highway'], ['literal', ['track', 'path']]],
          [
            'in',
            ['get', 'surface'],
            [
              'literal',
              ['unpaved', 'gravel', 'fine_gravel', 'dirt', 'ground', 'earth', 'sand', 'mud'],
            ],
          ],
        ],
        paint: {
          'line-color': palette.unpaved,
          'line-width': 1.5,
          'line-dasharray': [2, 2],
          'line-opacity': 0.55,
        },
      },
      {
        id: 'obfuscation-circles-outline',
        type: 'line',
        source: 'villa-intersection',
        filter: ['==', ['get', 'layerRole'], 'obfuscation_circle'],
        paint: {
          'line-color': palette.circleStroke,
          'line-width': 1.5,
          'line-dasharray': [4, 3],
          'line-opacity': 0.78,
        },
      },
      {
        id: 'intersection-footprint-fill',
        type: 'fill',
        source: 'villa-intersection',
        filter: ['==', ['get', 'layerRole'], 'intersection_footprint'],
        paint: {
          'fill-color': palette.footprintFill,
          'fill-opacity': 0.28,
        },
      },
      {
        id: 'intersection-footprint-stroke',
        type: 'line',
        source: 'villa-intersection',
        filter: ['==', ['get', 'layerRole'], 'intersection_footprint'],
        paint: {
          'line-color': palette.footprintStroke,
          'line-width': 2.5,
        },
      },
    ],
  };
}
