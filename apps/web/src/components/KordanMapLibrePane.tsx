'use client';

import maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';

import { fetchVillaIntersection } from '@/lib/api-client';
import { formatShortMillion, toFaDigits } from '@/lib/format-fa';
import type { RankedVilla } from '@/lib/types';
import {
  buildTorobVectorStyle,
  ensurePmtilesProtocol,
  KORDAN_DEFAULT_CENTER,
  KORDAN_DEFAULT_ZOOM,
  SUBREGION_CAMERA,
  SUBREGION_LABELS,
} from '@/map/torob-maplibre-style';

interface KordanMapLibrePaneProps {
  villas: RankedVilla[];
  corridorGeoJson: GeoJSON.FeatureCollection | null;
  selectedVillaId: string | null;
  subregion?: string;
  isNight: boolean;
  onSelectVilla: (villa: RankedVilla) => void;
  onHoverVilla: (publicId: string) => void;
  onApplyBboxFilter: (bbox: [number, number, number, number] | undefined) => void;
  hasActiveBbox: boolean;
}

export function KordanMapLibrePane({
  villas,
  corridorGeoJson,
  selectedVillaId,
  subregion,
  isNight,
  onSelectVilla,
  onHoverVilla,
  onApplyBboxFilter,
  hasActiveBbox,
}: KordanMapLibrePaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isNightRef = useRef(isNight);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const labelMarkersRef = useRef<maplibregl.Marker[]>([]);
  const intersectionCacheRef = useRef<Map<string, GeoJSON.FeatureCollection>>(new Map());
  const [styleReadyTick, setStyleReadyTick] = useState(0);
  const [showUnpaved, setShowUnpaved] = useState(true);
  const [activeReduction, setActiveReduction] = useState<string | null>(null);

  useEffect(() => {
    isNightRef.current = isNight;
  }, [isNight]);

  // Create the MapLibre instance once when the OSM corridor GeoJSON arrives.
  useEffect(() => {
    if (!containerRef.current || !corridorGeoJson) return;
    ensurePmtilesProtocol();

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildTorobVectorStyle(isNightRef.current, corridorGeoJson),
      center: KORDAN_DEFAULT_CENTER,
      zoom: KORDAN_DEFAULT_ZOOM,
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');

    const bumpStyleReady = () => setStyleReadyTick((tick) => tick + 1);
    map.on('load', bumpStyleReady);
    map.on('style.load', bumpStyleReady);

    // Lightweight browser-shaped RTL Persian neighborhood labels (zero external glyph CDN).
    const labels: maplibregl.Marker[] = SUBREGION_LABELS.map((item) => {
      const el = document.createElement('span');
      el.className =
        'pointer-events-none select-none px-1.5 py-0.5 rounded text-[11px] font-bold text-[var(--t-text-sec)] bg-[var(--t-bg-fog)]/75 border border-[var(--t-border-divider)]';
      el.textContent = item.name;
      return new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(item.lngLat)
        .addTo(map);
    });
    labelMarkersRef.current = labels;
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      labelMarkersRef.current.forEach((m) => m.remove());
      labelMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [corridorGeoJson]);

  // Switch Light/Night palette in place without destroying the map instance or losing camera state.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !corridorGeoJson) return;
    map.setStyle(buildTorobVectorStyle(isNight, corridorGeoJson));
  }, [isNight, corridorGeoJson]);

  // Sync unpaved track visibility on both toggle and style reloads.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyTick === 0) return;
    if (map.getLayer('osm-unpaved-tracks')) {
      map.setLayoutProperty('osm-unpaved-tracks', 'visibility', showUnpaved ? 'visible' : 'none');
    }
  }, [showUnpaved, styleReadyTick]);

  // Fly smoothly to chosen subregion or reset to full corridor when cleared.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyTick === 0) return;
    const cam = subregion ? SUBREGION_CAMERA[subregion] : undefined;
    if (cam) {
      map.flyTo({ center: cam.center, zoom: cam.zoom, duration: 550 });
    } else {
      map.flyTo({ center: KORDAN_DEFAULT_CENTER, zoom: KORDAN_DEFAULT_ZOOM, duration: 550 });
    }
  }, [subregion, styleReadyTick]);

  // Render villa price + arbitrage pins whenever villas, selection, or map readiness change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyTick === 0) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const villa of villas) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = villa.publicId === selectedVillaId;
      const priceLabel = formatShortMillion(villa.winningOffer.pricing.realTotalToman);
      btn.setAttribute('aria-label', `${villa.canonicalTitle} — ${priceLabel}`);
      btn.className = `cursor-pointer flex items-stretch overflow-hidden rounded-md border text-xs font-bold shadow-sm tabular-fa transition-colors ${
        isSelected
          ? 'bg-[var(--t-action-blue-bg)] text-white border-[var(--t-action-blue-bg)] z-20'
          : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] z-10'
      }`;

      const priceSpan = document.createElement('span');
      priceSpan.className = 'px-2 py-1';
      priceSpan.textContent = priceLabel;
      btn.appendChild(priceSpan);

      if (villa.arbitrageSavingToman >= 200_000 && villa.arbitrageSavingPct > 0) {
        const badge = document.createElement('span');
        badge.className =
          'px-1.5 py-1 bg-[var(--t-action-red-bg)] text-white text-[11px] font-semibold';
        badge.dir = 'ltr';
        badge.textContent = `-${toFaDigits(villa.arbitrageSavingPct)}%`;
        btn.appendChild(badge);
      }

      btn.addEventListener('mouseenter', () => onHoverVilla(villa.publicId));
      btn.addEventListener('click', () => onSelectVilla(villa));

      const marker = new maplibregl.Marker({ element: btn })
        .setLngLat([villa.centroidLng, villa.centroidLat])
        .addTo(map);
      markersRef.current.push(marker);
    }
  }, [villas, selectedVillaId, styleReadyTick, onHoverVilla, onSelectVilla]);

  // Apply (and cache) the PostGIS/Shapely ST_Intersection GeoJSON overlay on initial load, hover, and theme switch.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyTick === 0 || !selectedVillaId) return;
    let cancelled = false;

    const applyFeatureCollection = (fc: GeoJSON.FeatureCollection) => {
      if (cancelled || !mapRef.current) return;
      const source = mapRef.current.getSource('villa-intersection') as
        | maplibregl.GeoJSONSource
        | undefined;
      if (source) {
        source.setData(fc);
      }
      const foot = fc.features.find((f) => f.properties?.layerRole === 'intersection_footprint');
      if (foot?.properties?.uncertaintyReductionPct != null) {
        setActiveReduction(
          `تقاطع دایره‌های ابهام: کاهش ${toFaDigits(Math.round(Number(foot.properties.uncertaintyReductionPct)))}٪ عدم قطعیت`,
        );
      }
    };

    const cached = intersectionCacheRef.current.get(selectedVillaId);
    if (cached) {
      applyFeatureCollection(cached);
      return;
    }

    void fetchVillaIntersection(selectedVillaId)
      .then((fc) => {
        intersectionCacheRef.current.set(selectedVillaId, fc);
        applyFeatureCollection(fc);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [selectedVillaId, styleReadyTick]);

  const handleSearchThisArea = () => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    onApplyBboxFilter([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
  };

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden border border-[var(--t-border-default)] bg-[var(--t-bg-bright)]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Placed at start-3 (physical right in RTL) so it never overlaps NavigationControl at top-left. */}
      <div className="absolute top-3 start-3 z-10 flex flex-wrap items-center gap-2 max-w-[calc(100%-56px)]">
        <button
          type="button"
          onClick={handleSearchThisArea}
          className="cursor-pointer px-3 py-1.5 rounded-lg bg-[var(--t-bg-fog)]/95 border border-[var(--t-border-default)] text-xs font-semibold text-[var(--t-text-main)] shadow-sm"
        >
          جستجو در کادر فعلی نقشه
        </button>

        {hasActiveBbox && (
          <button
            type="button"
            onClick={() => onApplyBboxFilter(undefined)}
            className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-[var(--t-action-red-bg)] text-white text-xs font-semibold"
          >
            پاک کردن کادر
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowUnpaved((v) => !v)}
          className={`cursor-pointer px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
            showUnpaved
              ? 'bg-[var(--t-status-critical-bg)] text-[var(--t-status-critical-text)] border-[var(--t-action-red-bg)]'
              : 'bg-[var(--t-bg-fog)]/95 text-[var(--t-text-sec)] border-[var(--t-border-default)]'
          }`}
        >
          جاده‌های خاکی OSM
        </button>
      </div>

      <div className="absolute bottom-3 inset-x-3 z-10 px-3 py-2 rounded-lg bg-[var(--t-bg-fog)]/95 border border-[var(--t-border-default)] text-xs flex items-center justify-between gap-2">
        <span className="text-[var(--t-text-sec)] truncate">
          {activeReduction ?? 'روی هر ویلا هاور کنید تا تقاطع هندسی دایره‌های ابهام نمایش داده شود'}
        </span>
        <span className="font-semibold text-[var(--t-text-link)] shrink-0">
          <bdi dir="ltr">MapLibre GL + OSM</bdi>
        </span>
      </div>
    </div>
  );
}
