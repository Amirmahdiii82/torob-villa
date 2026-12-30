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

/**
 * Self-contained MapLibre GL v5 WebGL style backed by real OpenStreetMap GeoJSON ways
 * from PostGIS/Overpass so the map works at 60fps in Iran with zero external API keys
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
        unpaved: '#F43F5E',
      }
    : {
        background: '#F1F5F9',
        river: '#93C5FD',
        motorwayCasing: '#94A3B8',
        motorway: '#FFFFFF',
        secondary: '#CBD5E1',
        unpaved: '#CD2A39',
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
        id: 'osm-secondary-roads',
        type: 'line',
        source: 'osm-corridor',
        filter: ['in', ['get', 'highway'], ['literal', ['primary', 'secondary', 'trunk']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': palette.secondary, 'line-width': 2.2 },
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
          ['==', ['get', 'highway'], 'track'],
          ['in', ['get', 'surface'], ['literal', ['unpaved', 'gravel', 'dirt', 'ground']]],
        ],
        paint: {
          'line-color': palette.unpaved,
          'line-width': 1.6,
          'line-dasharray': [2, 2],
          'line-opacity': 0.6,
        },
      },
      {
        id: 'obfuscation-circles-outline',
        type: 'line',
        source: 'villa-intersection',
        filter: ['==', ['get', 'layerRole'], 'obfuscation_circle'],
        paint: {
          'line-color': '#3468CC',
          'line-width': 1.5,
          'line-dasharray': [4, 3],
          'line-opacity': 0.75,
        },
      },
      {
        id: 'intersection-footprint-fill',
        type: 'fill',
        source: 'villa-intersection',
        filter: ['==', ['get', 'layerRole'], 'intersection_footprint'],
        paint: {
          'fill-color': '#3468CC',
          'fill-opacity': 0.28,
        },
      },
      {
        id: 'intersection-footprint-stroke',
        type: 'line',
        source: 'villa-intersection',
        filter: ['==', ['get', 'layerRole'], 'intersection_footprint'],
        paint: {
          'line-color': '#CD2A39',
          'line-width': 2.5,
        },
      },
    ],
  };
}
