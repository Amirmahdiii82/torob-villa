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
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const [showUnpaved, setShowUnpaved] = useState(true);
  const [activeReduction, setActiveReduction] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || !corridorGeoJson) return;
    ensurePmtilesProtocol();

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildTorobVectorStyle(isNight, corridorGeoJson),
      center: KORDAN_DEFAULT_CENTER,
      zoom: KORDAN_DEFAULT_ZOOM,
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [corridorGeoJson, isNight]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    if (map.getLayer('osm-unpaved-tracks')) {
      map.setLayoutProperty('osm-unpaved-tracks', 'visibility', showUnpaved ? 'visible' : 'none');
    }
  }, [showUnpaved]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !subregion) return;
    const cam = SUBREGION_CAMERA[subregion];
    if (cam) {
      map.flyTo({ center: cam.center, zoom: cam.zoom, duration: 600 });
    }
  }, [subregion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const villa of villas) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = villa.publicId === selectedVillaId;
      btn.className = `cursor-pointer flex items-stretch overflow-hidden rounded-md border text-xs font-bold shadow-sm tabular-fa transition-colors ${
        isSelected
          ? 'bg-[#3468CC] text-white border-[#3468CC] z-20'
          : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] z-10'
      }`;

      const priceSpan = document.createElement('span');
      priceSpan.className = 'px-2 py-1';
      priceSpan.textContent = formatShortMillion(villa.winningOffer.pricing.realTotalToman);
      btn.appendChild(priceSpan);

      if (villa.arbitrageSavingPct > 0) {
        const badge = document.createElement('span');
        badge.className = 'px-1.5 py-1 bg-[#CD2A39] text-white text-[11px] font-semibold';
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
  }, [villas, selectedVillaId, onHoverVilla, onSelectVilla]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedVillaId) return;
    let cancelled = false;

    void fetchVillaIntersection(selectedVillaId)
      .then((fc) => {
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
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [selectedVillaId]);

  const handleSearchThisArea = () => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    onApplyBboxFilter([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
  };

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden border border-[var(--t-border-default)] bg-[var(--t-bg-bright)]">
      <div ref={containerRef} className="w-full h-full" />

      <div className="absolute top-3 end-3 z-10 flex flex-wrap items-center gap-2">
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
