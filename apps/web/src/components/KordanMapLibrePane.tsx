'use client';

import {
  Check,
  Compass,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Star,
  Wallet,
  X,
} from 'lucide-react';
import maplibregl from 'maplibre-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Supercluster from 'supercluster';

import { fetchVillaApproximateZone } from '@/lib/api-client';
import {
  formatMapPrice,
  formatMillionLabel,
  formatToman,
  PLATFORM_LABEL,
  PROPERTY_TYPE_LABEL,
  toFaDigits,
} from '@/lib/format-fa';
import type { RankedVilla, SubregionStat } from '@/lib/types';
import { buildTerritoryGeoJson, KORDAN_NEIGHBORHOODS } from '@/map/kordan-neighborhoods';
import {
  attachTorobOverlayLayers,
  ensurePersianRtlPlugin,
  ensurePmtilesProtocol,
  KORDAN_DEFAULT_CENTER,
  KORDAN_DEFAULT_ZOOM,
  loadTorobAlborzStyle,
  type MapLayerMode,
  SUBREGION_CAMERA,
} from '@/map/torob-maplibre-style';

interface KordanMapLibrePaneProps {
  villas: RankedVilla[];
  subregionStats: SubregionStat[];
  selectedVillaId: string | null;
  subregion?: string;
  maxBudgetToman?: number;
  isNight: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onOpenDossier: (villa: RankedVilla) => void;
  onHoverVilla: (publicId: string) => void;
  onSelectSubregion: (subregion?: string) => void;
  onApplyBboxFilter: (bbox: [number, number, number, number] | undefined) => void;
  onApplyBudget?: (maxBudgetToman: number | undefined) => void;
  onBottomOverlayChange?: (hasOverlay: boolean) => void;
  hasActiveBbox: boolean;
}

interface MarkerDomEntry {
  marker: maplibregl.Marker;
  inner: HTMLButtonElement;
  price: number;
  isSelected: boolean;
  isCluster: boolean;
}

interface VillaPointProps {
  villaId: string;
  minPrice: number;
}

interface ClusterAggregateProps {
  minPrice: number;
}

export function KordanMapLibrePane({
  villas,
  subregionStats,
  selectedVillaId,
  subregion,
  maxBudgetToman,
  isNight,
  isExpanded = false,
  onToggleExpand,
  onOpenDossier,
  onHoverVilla,
  onSelectSubregion,
  onApplyBboxFilter,
  onApplyBudget,
  onBottomOverlayChange,
  hasActiveBbox,
}: KordanMapLibrePaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isNightRef = useRef(isNight);
  const layerModeRef = useRef<MapLayerMode>('map');
  const subregionRef = useRef(subregion);
  const autoSearchRef = useRef(false);
  const programmaticMoveRef = useRef(false);
  const lastMarkerClickAtRef = useRef(0);
  const onApplyBboxRef = useRef(onApplyBboxFilter);
  const onSelectSubregionRef = useRef(onSelectSubregion);
  const onHoverVillaRef = useRef(onHoverVilla);
  const markersRef = useRef<MarkerDomEntry[]>([]);
  const intersectionCacheRef = useRef<Map<string, GeoJSON.FeatureCollection>>(new Map());

  const [styleReadyTick, setStyleReadyTick] = useState(0);
  const [viewportTick, setViewportTick] = useState(0);
  const [hoveredSubregion, setHoveredSubregion] = useState<string | null>(null);
  const [previewVilla, setPreviewVilla] = useState<RankedVilla | null>(null);
  const [visitedIds, setVisitedIds] = useState<Set<string>>(() => new Set());
  const [autoSearchOnMove, setAutoSearchOnMove] = useState(false);
  const [mapMovedByUser, setMapMovedByUser] = useState(false);
  const [layerMode, setLayerMode] = useState<MapLayerMode>('map');

  // Local 60fps Budget Dimming state (isolated from page.tsx — zero parent re-renders while sliding!)
  const priceBounds = useMemo(() => {
    const prices = villas.map((v) => v.winningOffer.pricing.realTotalToman).filter((p) => p > 0);
    if (prices.length === 0) return { min: 6_000_000, max: 30_000_000 };
    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const min = Math.max(2_000_000, Math.floor(rawMin / 500_000) * 500_000);
    const max = Math.max(min + 1_000_000, Math.ceil(rawMax / 500_000) * 500_000);
    return { min, max };
  }, [villas]);

  const boundsKey = `${maxBudgetToman ?? ''}:${priceBounds.min}:${priceBounds.max}`;
  const defaultBudget = maxBudgetToman
    ? Math.min(priceBounds.max, Math.max(priceBounds.min, maxBudgetToman))
    : priceBounds.max;

  const [budgetSliderOpen, setBudgetSliderOpen] = useState(false);
  const [draftBudgetState, setDraftBudgetState] = useState<{ key: string; value: number }>({
    key: '',
    value: defaultBudget,
  });
  const draftBudget = draftBudgetState.key === boundsKey ? draftBudgetState.value : defaultBudget;
  const activeBudgetCutoffRef = useRef<number | null>(null);

  const applyBudgetDimmingToDom = useCallback((cutoff: number | null) => {
    activeBudgetCutoffRef.current = cutoff;
    for (const entry of markersRef.current) {
      if (entry.isCluster) {
        const dimmed = cutoff !== null && entry.price > cutoff;
        entry.inner.style.opacity = dimmed ? '0.32' : '1';
        continue;
      }
      const dimmed = cutoff !== null && entry.price > cutoff;
      entry.inner.style.opacity = dimmed ? '0.24' : '1';
      entry.inner.style.transform = entry.isSelected
        ? 'scale(1.08)'
        : dimmed
          ? 'scale(0.92)'
          : 'scale(1)';
    }
  }, []);

  // Re-apply dimming whenever slider opens/closes or draftBudget changes
  useEffect(() => {
    const effectiveCutoff = budgetSliderOpen && draftBudget < priceBounds.max ? draftBudget : null;
    applyBudgetDimmingToDom(effectiveCutoff);
  }, [budgetSliderOpen, draftBudget, priceBounds.max, applyBudgetDimmingToDom]);

  // Notify parent when any bottom map overlay is active (mobile mutual exclusion: previewVilla > BudgetSlider > CompareFloatingBar)
  useEffect(() => {
    onBottomOverlayChange?.(Boolean(previewVilla || budgetSliderOpen));
  }, [previewVilla, budgetSliderOpen, onBottomOverlayChange]);

  useEffect(() => {
    isNightRef.current = isNight;
    layerModeRef.current = layerMode;
    subregionRef.current = subregion;
    autoSearchRef.current = autoSearchOnMove;
    onApplyBboxRef.current = onApplyBboxFilter;
    onSelectSubregionRef.current = onSelectSubregion;
    onHoverVillaRef.current = onHoverVilla;
  }, [
    isNight,
    layerMode,
    subregion,
    autoSearchOnMove,
    onApplyBboxFilter,
    onSelectSubregion,
    onHoverVilla,
  ]);

  // Resize MapLibre cleanly when toggling expanded/split view
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const id = window.setTimeout(() => map.resize(), 60);
    return () => window.clearTimeout(id);
  }, [isExpanded]);

  const villaById = useMemo(() => new Map(villas.map((v) => [v.publicId, v])), [villas]);

  // Price-aware Supercluster: every cluster knows the cheapest real total inside it
  const clusterIndex = useMemo(() => {
    const sc = new Supercluster<VillaPointProps, ClusterAggregateProps>({
      radius: 72,
      maxZoom: 14,
      minPoints: 2,
      map: (props) => ({ minPrice: props.minPrice }),
      reduce: (acc, props) => {
        if (props.minPrice < acc.minPrice) acc.minPrice = props.minPrice;
      },
    });
    sc.load(
      villas.map((v) => ({
        type: 'Feature' as const,
        properties: {
          villaId: v.publicId,
          minPrice: v.winningOffer.pricing.realTotalToman,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [v.centroidLng, v.centroidLat],
        },
      })),
    );
    return sc;
  }, [villas]);

  const emitCurrentBounds = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    onApplyBboxRef.current([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
  }, []);

  // Mount MapLibre once with light/night basemap styling
  useEffect(() => {
    if (!containerRef.current) return;
    let disposed = false;
    ensurePmtilesProtocol();
    ensurePersianRtlPlugin();

    void loadTorobAlborzStyle(isNightRef.current, layerModeRef.current).then((themedStyle) => {
      if (disposed || !containerRef.current) return;

      const initCam = subregionRef.current ? SUBREGION_CAMERA[subregionRef.current] : undefined;
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: themedStyle,
        center: initCam ? initCam.center : KORDAN_DEFAULT_CENTER,
        zoom: initCam ? initCam.zoom : KORDAN_DEFAULT_ZOOM,
        attributionControl: false,
      });

      map.on('style.load', () => {
        if (disposed) return;
        attachTorobOverlayLayers(map, isNightRef.current, subregionRef.current, null);
        setStyleReadyTick((t) => t + 1);
        setViewportTick((t) => t + 1);
      });

      map.on('moveend', () => {
        if (disposed) return;
        setViewportTick((t) => t + 1);
        if (programmaticMoveRef.current) {
          programmaticMoveRef.current = false;
          return;
        }
        if (autoSearchRef.current) {
          setMapMovedByUser(false);
          const b = map.getBounds();
          onApplyBboxRef.current([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
        } else {
          setMapMovedByUser(true);
        }
      });

      map.on('mousemove', 'neighborhoods-fill', (e) => {
        const name = e.features?.[0]?.properties?.name as string | undefined;
        if (name) setHoveredSubregion(name);
      });

      map.on('mouseleave', 'neighborhoods-fill', () => {
        setHoveredSubregion(null);
      });

      // Clicking map background closes preview card; never interferes with marker clicks
      map.on('click', () => {
        if (Date.now() - lastMarkerClickAtRef.current < 180) return;
        setPreviewVilla(null);
      });

      mapRef.current = map;
    });

    return () => {
      disposed = true;
      markersRef.current.forEach((m) => m.marker.remove());
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Theme or map/satellite layer switch without recreating the map
  const prevStyleKeyRef = useRef(`${isNight}:${layerMode}`);
  useEffect(() => {
    const nextKey = `${isNight}:${layerMode}`;
    if (prevStyleKeyRef.current === nextKey) return;
    prevStyleKeyRef.current = nextKey;
    const map = mapRef.current;
    if (!map) return;
    void loadTorobAlborzStyle(isNight, layerMode).then((themedStyle) => {
      mapRef.current?.setStyle(themedStyle);
    });
  }, [isNight, layerMode]);

  // Sync territory highlight layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyTick === 0) return;
    const src = map.getSource('kordan-neighborhoods') as maplibregl.GeoJSONSource | undefined;
    src?.setData(buildTerritoryGeoJson(subregion, hoveredSubregion));
  }, [subregion, hoveredSubregion, styleReadyTick]);

  // Fly smoothly ONLY when the user picks/clears a subregion
  const lastFlownSubregionRef = useRef<string | undefined>(subregion);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyTick === 0) return;
    if (lastFlownSubregionRef.current === subregion) return;
    lastFlownSubregionRef.current = subregion;

    const cam = subregion ? SUBREGION_CAMERA[subregion] : undefined;
    programmaticMoveRef.current = true;
    map.flyTo({
      center: cam ? cam.center : KORDAN_DEFAULT_CENTER,
      zoom: cam ? cam.zoom : KORDAN_DEFAULT_ZOOM,
      duration: 500,
    });
  }, [subregion, styleReadyTick]);

  // Render price+rating markers and clusters (keep transforms off MapLibre's outer element)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyTick === 0) return;

    markersRef.current.forEach((m) => m.marker.remove());
    markersRef.current = [];

    const bounds = map.getBounds();
    const zoom = Math.floor(map.getZoom());
    const clusters = clusterIndex.getClusters(
      [
        bounds.getWest() - 0.05,
        bounds.getSouth() - 0.05,
        bounds.getEast() + 0.05,
        bounds.getNorth() + 0.05,
      ],
      zoom,
    );

    for (const feat of clusters) {
      const [lng, lat] = feat.geometry.coordinates;
      const props = feat.properties as {
        cluster?: boolean;
        cluster_id?: number;
        point_count?: number;
        minPrice?: number;
        villaId?: string;
      };

      const wrapper = document.createElement('div');
      wrapper.style.zIndex = '10';

      if (props.cluster && props.cluster_id != null && props.point_count != null) {
        const count = props.point_count;
        const minLabel = props.minPrice ? formatMapPrice(props.minPrice) : '';
        wrapper.style.zIndex = '20';

        // Cluster pill: count badge + minimum real price
        const inner = document.createElement('button');
        inner.type = 'button';
        inner.setAttribute('aria-label', `${toFaDigits(count)} اقامتگاه از ${minLabel}`);
        inner.style.boxShadow = '0 4px 14px rgba(15, 23, 42, 0.24)';
        inner.className =
          'tv-pin-inner cursor-pointer flex items-center gap-1.5 ps-1 pe-2.5 py-1 rounded-full bg-[#171A21] text-white ring-2 ring-white/90 text-xs font-bold tabular-fa whitespace-nowrap';

        const countBadge = document.createElement('span');
        countBadge.className =
          'min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#D73948] text-white text-[11px] font-extrabold inline-flex items-center justify-center';
        countBadge.textContent = toFaDigits(count);

        const priceSpan = document.createElement('span');
        priceSpan.className = 'text-[11px] font-semibold tracking-normal';
        priceSpan.textContent = `از ${minLabel}`;

        inner.appendChild(countBadge);
        inner.appendChild(priceSpan);
        wrapper.appendChild(inner);

        const clusterId = props.cluster_id;
        inner.addEventListener('click', (ev) => {
          ev.stopPropagation();
          lastMarkerClickAtRef.current = Date.now();
          const leaves = clusterIndex.getLeaves(clusterId, 100);
          if (leaves.length >= 2) {
            const box = new maplibregl.LngLatBounds();
            for (const leaf of leaves) {
              box.extend(leaf.geometry.coordinates as [number, number]);
            }
            programmaticMoveRef.current = true;
            map.fitBounds(box, { padding: 80, maxZoom: 14.5, duration: 480 });
          } else {
            programmaticMoveRef.current = true;
            map.easeTo({
              center: [lng, lat],
              zoom: Math.min(15, map.getZoom() + 1.8),
              duration: 420,
            });
          }
        });

        const marker = new maplibregl.Marker({ element: wrapper, anchor: 'center' })
          .setLngLat([lng, lat])
          .addTo(map);
        markersRef.current.push({
          marker,
          inner,
          price: props.minPrice ?? 0,
          isSelected: false,
          isCluster: true,
        });
      } else if (props.villaId) {
        const villa = villaById.get(props.villaId);
        if (!villa) continue;

        const isSelected =
          villa.publicId === selectedVillaId || villa.publicId === previewVilla?.publicId;
        const isVisited = !isSelected && visitedIds.has(villa.publicId);
        const priceLabel = formatMapPrice(villa.winningOffer.pricing.realTotalToman);
        const ratingLabel = toFaDigits(villa.bayesianRating.toFixed(1).replace('.', '٫'));
        wrapper.style.zIndex = isSelected ? '35' : isVisited ? '12' : '16';

        const inner = document.createElement('button');
        inner.type = 'button';
        inner.setAttribute('aria-label', `${villa.canonicalTitle} — ${priceLabel}`);
        inner.style.boxShadow = isSelected
          ? '0 6px 18px rgba(215, 57, 72, 0.36)'
          : '0 2px 8px rgba(15, 23, 42, 0.14)';
        inner.style.transition =
          'opacity 140ms ease, transform 140ms cubic-bezier(0.23, 1, 0.32, 1)';
        inner.className = `tv-pin-inner cursor-pointer relative flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-extrabold tabular-fa whitespace-nowrap ${
          isSelected
            ? 'bg-[#D73948] text-white border-[#D73948] ring-2 ring-white'
            : isVisited
              ? 'bg-[var(--t-bg-bright)] text-[var(--t-text-sec)] border-[var(--t-border-default)]'
              : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)]'
        }`;

        const priceSpan = document.createElement('span');
        priceSpan.textContent = priceLabel;
        inner.appendChild(priceSpan);

        if (villa.mergedReviewsCount > 0) {
          const ratingSpan = document.createElement('span');
          ratingSpan.className = `text-[10px] font-bold inline-flex items-center gap-0.5 ${
            isSelected ? 'text-white/90' : 'text-[var(--t-text-sec)]'
          }`;
          ratingSpan.textContent = `★ ${ratingLabel}`;
          inner.appendChild(ratingSpan);
        }

        wrapper.appendChild(inner);

        inner.addEventListener('mouseenter', () => onHoverVillaRef.current(villa.publicId));
        inner.addEventListener('click', (ev) => {
          ev.stopPropagation();
          lastMarkerClickAtRef.current = Date.now();
          onHoverVillaRef.current(villa.publicId);
          // Mutual exclusion: opening preview closes budget slider so they never collide on mobile
          setBudgetSliderOpen(false);
          setPreviewVilla(villa);
          setVisitedIds((prev) => {
            if (prev.has(villa.publicId)) return prev;
            const next = new Set(prev);
            next.add(villa.publicId);
            return next;
          });
        });

        const marker = new maplibregl.Marker({ element: wrapper, anchor: 'bottom' })
          .setLngLat([lng, lat])
          .addTo(map);
        markersRef.current.push({
          marker,
          inner,
          price: villa.winningOffer.pricing.realTotalToman,
          isSelected,
          isCluster: false,
        });
      }
    }

    // Re-apply active budget dimming immediately after marker rebuild so zoom/pan never resets dimming!
    applyBudgetDimmingToDom(activeBudgetCutoffRef.current);
  }, [
    clusterIndex,
    villaById,
    selectedVillaId,
    previewVilla,
    visitedIds,
    styleReadyTick,
    viewportTick,
    applyBudgetDimmingToDom,
  ]);

  // Show partner-safe approximate neighborhood zone
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadyTick === 0) return;
    const src = map.getSource('villa-approximate-zone') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;

    if (!previewVilla) {
      src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    let cancelled = false;
    const targetId = previewVilla.publicId;
    const cached = intersectionCacheRef.current.get(targetId);
    if (cached) {
      src.setData(cached);
      return;
    }

    void fetchVillaApproximateZone(targetId)
      .then((fc) => {
        if (cancelled) return;
        intersectionCacheRef.current.set(targetId, fc);
        const liveSrc = mapRef.current?.getSource('villa-approximate-zone') as
          | maplibregl.GeoJSONSource
          | undefined;
        liveSrc?.setData(fc);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [previewVilla, styleReadyTick]);

  const countByRegion = useMemo(
    () => new Map(subregionStats.map((s) => [s.subregion, s.count])),
    [subregionStats],
  );

  const handleZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ zoom: map.getZoom() + delta, duration: 220 });
  };

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    const cam = subregion ? SUBREGION_CAMERA[subregion] : undefined;
    programmaticMoveRef.current = true;
    map.flyTo({
      center: cam ? cam.center : KORDAN_DEFAULT_CENTER,
      zoom: cam ? cam.zoom : KORDAN_DEFAULT_ZOOM,
      duration: 450,
    });
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F3F2EE] torob-map-pane">
      <div ref={containerRef} className="w-full h-full" />

      {/* Top Territory Bar & Auto-Search Toggle */}
      <div className="absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div
          style={{ boxShadow: 'var(--t-shadow-md)' }}
          className="pointer-events-auto flex items-center gap-1 p-1 rounded-xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] overflow-x-auto max-w-full"
        >
          <button
            type="button"
            onClick={() => {
              setPreviewVilla(null);
              onSelectSubregion(undefined);
              onApplyBboxFilter(undefined);
            }}
            className={`cursor-pointer h-7 px-2.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
              !subregion && !hasActiveBbox
                ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)]'
                : 'text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]'
            }`}
          >
            همه
          </button>
          {KORDAN_NEIGHBORHOODS.map((n) => {
            const active = subregion === n.name;
            const count = countByRegion.get(n.name);
            return (
              <button
                key={n.name}
                type="button"
                onMouseEnter={() => setHoveredSubregion(n.name)}
                onMouseLeave={() => setHoveredSubregion(null)}
                onClick={() => {
                  setPreviewVilla(null);
                  onSelectSubregion(active ? undefined : n.name);
                }}
                className={`cursor-pointer h-7 px-2.5 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1 tabular-fa shrink-0 ${
                  active
                    ? 'bg-[var(--t-action-red-bg)] text-white'
                    : 'text-[var(--t-text-main)] hover:bg-[var(--t-bg-bright)]'
                }`}
              >
                <span>{n.name}</span>
                {count != null && (
                  <span className={active ? 'opacity-85' : 'text-[var(--t-text-muted)]'}>
                    {toFaDigits(count)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const next = !autoSearchOnMove;
              setAutoSearchOnMove(next);
              if (next) emitCurrentBounds();
              else onApplyBboxFilter(undefined);
            }}
            style={{ boxShadow: 'var(--t-shadow-md)' }}
            className={`cursor-pointer h-8 px-3 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-colors ${
              autoSearchOnMove
                ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
                : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)]'
            }`}
          >
            <span
              className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                autoSearchOnMove
                  ? 'bg-[var(--t-action-red-bg)] border-transparent text-white'
                  : 'border-[var(--t-border-strong)]'
              }`}
            >
              {autoSearchOnMove && <Check className="w-2.5 h-2.5" aria-hidden="true" />}
            </span>
            <span>جستجو با حرکت نقشه</span>
          </button>

          {hasActiveBbox && !autoSearchOnMove && (
            <button
              type="button"
              onClick={() => {
                setMapMovedByUser(false);
                onApplyBboxFilter(undefined);
              }}
              style={{ boxShadow: 'var(--t-shadow-sm)' }}
              className="cursor-pointer h-8 px-2.5 rounded-xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] text-[11px] font-bold text-[var(--t-color-brand-red)] flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>لغو محدوده</span>
            </button>
          )}
        </div>
      </div>

      {/* Baymard "Search This Area" Floating Pill after Manual Pan/Zoom */}
      {mapMovedByUser && !autoSearchOnMove && (
        <div className="absolute top-14 inset-x-0 z-20 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => {
              setMapMovedByUser(false);
              emitCurrentBounds();
            }}
            style={{ boxShadow: 'var(--t-shadow-md)' }}
            className="pointer-events-auto cursor-pointer h-9 px-4 rounded-full bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] hover:opacity-95 active:scale-[0.97] text-xs font-bold inline-flex items-center gap-1.5 transition-[opacity,transform]"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span>جستجو در این محدوده</span>
          </button>
        </div>
      )}

      {/* Floating Vertical Control Rail (Zoom, Budget Dimmer, Map/Satellite, Fullscreen, Recenter) */}
      <div
        className={`absolute end-3 z-20 flex flex-col items-center gap-2 ${
          previewVilla || budgetSliderOpen ? 'bottom-36 sm:bottom-4' : 'bottom-20 lg:bottom-4'
        }`}
      >
        {/* Zoom Pill */}
        <div
          style={{ boxShadow: 'var(--t-shadow-md)' }}
          className="flex flex-col rounded-xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] overflow-hidden divide-y divide-[var(--t-border-divider)]"
        >
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="بزرگنمایی نقشه"
            className="cursor-pointer w-9 h-9 flex items-center justify-center text-[var(--t-text-main)] hover:bg-[var(--t-bg-bright)] transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="کوچک‌نمایی نقشه"
            className="cursor-pointer w-9 h-9 flex items-center justify-center text-[var(--t-text-main)] hover:bg-[var(--t-bg-bright)] transition-colors"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Budget Dimming Slider Toggle (60fps local pin dimming, zero Choropleth/Heatmap soup) */}
        <button
          type="button"
          onClick={() => {
            setBudgetSliderOpen((open) => {
              const next = !open;
              if (next) setPreviewVilla(null);
              return next;
            });
          }}
          aria-pressed={budgetSliderOpen}
          aria-label="فیلتر زنده بودجه روی نقشه"
          title="فیلتر زنده بودجه روی نقشه"
          style={{ boxShadow: 'var(--t-shadow-md)' }}
          className={`cursor-pointer w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
            budgetSliderOpen
              ? 'bg-[var(--t-action-red-bg)] text-white border-transparent'
              : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)]'
          }`}
        >
          <Wallet className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Map / Satellite Toggle */}
        <button
          type="button"
          onClick={() => setLayerMode((m) => (m === 'map' ? 'satellite' : 'map'))}
          aria-label={layerMode === 'map' ? 'نمای ماهواره‌ای' : 'نمای نقشه'}
          title={layerMode === 'map' ? 'نمای ماهواره‌ای' : 'نمای نقشه'}
          style={{ boxShadow: 'var(--t-shadow-md)' }}
          className={`cursor-pointer w-9 h-9 rounded-xl border flex items-center justify-center transition-colors ${
            layerMode === 'satellite'
              ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
              : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)]'
          }`}
        >
          {layerMode === 'map' ? (
            <Layers className="w-4 h-4" aria-hidden="true" />
          ) : (
            <MapIcon className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        {/* Expand / Split Toggle (Desktop) */}
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label={isExpanded ? 'بازگشت به نمای دوتایی' : 'گسترش نقشه'}
            title={isExpanded ? 'بازگشت به نمای دوتایی' : 'گسترش نقشه'}
            style={{ boxShadow: 'var(--t-shadow-md)' }}
            className="hidden lg:flex cursor-pointer w-9 h-9 rounded-xl bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] items-center justify-center transition-colors"
          >
            {isExpanded ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}

        {/* Recenter Button */}
        <button
          type="button"
          onClick={handleRecenter}
          aria-label="بازگشت به نمای کل منطقه"
          title="بازگشت به نمای کل منطقه"
          style={{ boxShadow: 'var(--t-shadow-md)' }}
          className="cursor-pointer w-9 h-9 rounded-full bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] hover:opacity-90 flex items-center justify-center transition-opacity"
        >
          <Compass className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Local 60fps Budget Dimmer Dock (Mutually exclusive with previewVilla) */}
      {budgetSliderOpen && !previewVilla && villas.length > 0 && (
        <div
          style={{ boxShadow: 'var(--t-shadow-lg)' }}
          className="absolute bottom-20 lg:bottom-4 inset-x-3 sm:inset-x-4 mx-auto max-w-[420px] z-30 rounded-2xl bg-[var(--t-bg-fog)]/95 backdrop-blur-md border border-[var(--t-border-default)] p-3.5 space-y-2.5 tabular-fa"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-[var(--t-text-main)] flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-[var(--t-color-brand-red)]" aria-hidden="true" />
              <span>سقف بودجه روی نقشه: {formatMillionLabel(draftBudget)}</span>
            </span>
            <button
              type="button"
              onClick={() => setBudgetSliderOpen(false)}
              aria-label="بستن اسلایدر بودجه"
              className="cursor-pointer p-1 rounded-lg text-[var(--t-text-muted)] hover:bg-[var(--t-bg-bright)]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <input
            type="range"
            aria-label="تنظیم سقف بودجه نقشه"
            min={priceBounds.min}
            max={priceBounds.max}
            step={500_000}
            value={draftBudget}
            onInput={(e) => {
              const next = Number((e.target as HTMLInputElement).value);
              applyBudgetDimmingToDom(next < priceBounds.max ? next : null);
            }}
            onChange={(e) => setDraftBudgetState({ key: boundsKey, value: Number(e.target.value) })}
            className="w-full accent-[var(--t-color-brand-red)] cursor-pointer"
          />

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[var(--t-text-sec)]">
              {toFaDigits(
                villas.filter((v) => v.winningOffer.pricing.realTotalToman <= draftBudget).length,
              )}{' '}
              از {toFaDigits(villas.length)} اقامتگاه در این بودجه
            </span>
            {onApplyBudget && (
              <button
                type="button"
                onClick={() => {
                  onApplyBudget(draftBudget < priceBounds.max ? draftBudget : undefined);
                  setBudgetSliderOpen(false);
                }}
                className="cursor-pointer h-8 px-3 rounded-lg bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] text-white text-[11px] font-bold transition-colors"
              >
                اعمال روی لیست
              </button>
            )}
          </div>
        </div>
      )}

      {/* Centered Bottom Preview Card */}
      {previewVilla && (
        <div
          style={{ boxShadow: 'var(--t-shadow-lg)' }}
          className="absolute bottom-20 lg:bottom-4 inset-x-3 sm:inset-x-4 mx-auto max-w-[420px] z-30 rounded-2xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] p-3 flex items-center gap-3"
        >
          <div className="relative w-24 h-20 rounded-xl overflow-hidden shrink-0 bg-[var(--t-bg-bright)]">
            <img
              src={previewVilla.photos[0]}
              alt={previewVilla.canonicalTitle}
              className="w-full h-full object-cover"
            />
            {previewVilla.propertyType && (
              <span className="absolute top-1 start-1 px-1.5 py-0.5 rounded-md bg-zinc-950/75 text-white text-[9px] font-semibold">
                {PROPERTY_TYPE_LABEL[previewVilla.propertyType]}
              </span>
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--t-text-sec)] truncate tabular-fa">
                {previewVilla.microLocation} · {toFaDigits(previewVilla.bedrooms)} خواب ·{' '}
                {toFaDigits(previewVilla.buildingAreaSqm)} متر
              </span>
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--t-commerce-rating-fg)] tabular-fa shrink-0">
                <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                {toFaDigits(previewVilla.bayesianRating.toFixed(1).replace('.', '٫'))}
              </span>
            </div>
            <h3 className="text-sm font-bold text-[var(--t-text-main)] m-0 truncate">
              {previewVilla.canonicalTitle}
            </h3>
            <div className="flex items-center justify-between gap-2 pt-0.5 tabular-fa">
              <div className="min-w-0">
                <span className="text-sm font-extrabold text-[var(--t-text-main)]">
                  {formatToman(previewVilla.winningOffer.pricing.realTotalToman)}
                </span>{' '}
                <span className="text-[11px] text-[var(--t-text-sec)]">
                  تومان · {PLATFORM_LABEL[previewVilla.winningOffer.platform]}
                </span>
                {previewVilla.arbitrageSavingToman >= 250_000 && (
                  <div className="text-[10px] font-bold text-[var(--t-status-positive-text)]">
                    {formatMillionLabel(previewVilla.arbitrageSavingToman)} ارزان‌تر · نفری{' '}
                    {formatMapPrice(previewVilla.winningOffer.pricing.perPersonToman)}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenDossier(previewVilla)}
                className="cursor-pointer h-8 px-3 rounded-lg bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] active:scale-[0.97] text-white text-xs font-bold transition-[background-color,transform] duration-150 shrink-0"
              >
                مقایسه {toFaDigits(previewVilla.evaluatedOffers.length)} سایت
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPreviewVilla(null)}
            aria-label="بستن پیش‌نمایش"
            className="cursor-pointer self-start p-1 rounded-lg text-[var(--t-text-muted)] hover:bg-[var(--t-bg-bright)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
