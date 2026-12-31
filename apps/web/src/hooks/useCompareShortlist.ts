'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { fetchVillaById } from '@/lib/api-client';
import type { RankedVilla, StayDayType, VillaSearchParams } from '@/lib/types';

export const MAX_COMPARE_VILLAS = 3;
const STORAGE_KEY = 'torob-villa:compare-ids:v1';

function parseCompareIdsFromSearch(search: string): string[] {
  const raw = new URLSearchParams(search).get('compare');
  if (!raw) return [];
  const unique: string[] = [];
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (id && !unique.includes(id)) {
      unique.push(id);
      if (unique.length >= MAX_COMPARE_VILLAS) break;
    }
  }
  return unique;
}

function readStoredCompareIds(): string[] {
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.length > 0)
      .slice(0, MAX_COMPARE_VILLAS);
  } catch {
    return [];
  }
}

export function useCompareShortlist(
  liveVillas: readonly RankedVilla[],
  liveNearMatches: readonly RankedVilla[],
  params: VillaSearchParams,
) {
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [cachedById, setCachedById] = useState<Record<string, RankedVilla>>({});
  const [resolvedStayById, setResolvedStayById] = useState<Record<string, string>>({});
  const inFlightKeyRef = useRef<string>('');

  const activeDayType: StayDayType = params.dayType ?? (params.isWeekend ? 'weekend' : 'weekday');
  const staySignature = `${params.guests}:${params.adults ?? ''}:${params.childrenUnder5 ?? 0}:${params.nights}:${activeDayType}:${params.checkIn ?? ''}:${params.checkOut ?? ''}`;

  // Hydrate initial ?compare= from URL (auto-opening modal when shared with >= 2 villas!).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      const fromUrl = parseCompareIdsFromSearch(window.location.search);
      if (fromUrl.length > 0) {
        setCompareIds(fromUrl);
        if (fromUrl.length >= 2) setIsModalOpen(true);
      } else {
        const stored = readStoredCompareIds();
        if (stored.length > 0) setCompareIds(stored);
      }
      setHydrated(true);
    };

    syncFromUrl();

    const onPopState = () => {
      const ids = parseCompareIdsFromSearch(window.location.search);
      setCompareIds(ids);
      if (ids.length >= 2) setIsModalOpen(true);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Persist compareIds in sessionStorage for seamless navigation.
  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    try {
      if (compareIds.length > 0) {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(compareIds));
      } else {
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota issues.
    }
  }, [compareIds, hydrated]);

  const liveMap = useMemo(() => {
    const map = new Map<string, RankedVilla>();
    for (const v of liveNearMatches) map.set(v.publicId, v);
    for (const v of liveVillas) map.set(v.publicId, v);
    return map;
  }, [liveVillas, liveNearMatches]);

  const missingOrStaleIds = useMemo(() => {
    if (!hydrated || compareIds.length === 0) return [];
    return compareIds.filter((id) => !liveMap.has(id) && resolvedStayById[id] !== staySignature);
  }, [hydrated, compareIds, liveMap, resolvedStayById, staySignature]);

  // Directly fetch any compared villa IDs missing from current search results (or stale after stay change).
  useEffect(() => {
    if (missingOrStaleIds.length === 0) return;
    const fetchKey = `${staySignature}::${missingOrStaleIds.join(',')}`;
    inFlightKeyRef.current = fetchKey;
    let cancelled = false;

    void Promise.all(
      missingOrStaleIds.map(async (id) => {
        try {
          const villa = await fetchVillaById(id, {
            guests: params.guests,
            adults: params.adults,
            childrenUnder5: params.childrenUnder5,
            nights: params.nights,
            isWeekend: params.isWeekend,
            dayType: activeDayType,
            checkIn: params.checkIn,
            checkOut: params.checkOut,
          });
          return { id, villa };
        } catch {
          return { id, villa: null };
        }
      }),
    ).then((results) => {
      if (cancelled || inFlightKeyRef.current !== fetchKey) return;
      const fetched: Record<string, RankedVilla> = {};
      const resolvedMark: Record<string, string> = {};
      for (const item of results) {
        resolvedMark[item.id] = staySignature;
        if (item.villa) fetched[item.id] = item.villa;
      }
      if (Object.keys(fetched).length > 0) {
        setCachedById((prev) => ({ ...prev, ...fetched }));
      }
      setResolvedStayById((prev) => ({ ...prev, ...resolvedMark }));
    });

    return () => {
      cancelled = true;
    };
  }, [
    missingOrStaleIds,
    staySignature,
    params.guests,
    params.adults,
    params.childrenUnder5,
    params.nights,
    params.isWeekend,
    activeDayType,
    params.checkIn,
    params.checkOut,
  ]);

  const comparedVillas = useMemo(() => {
    const out: RankedVilla[] = [];
    for (const id of compareIds) {
      const resolved = liveMap.get(id) ?? cachedById[id];
      if (resolved) out.push(resolved);
    }
    return out;
  }, [compareIds, liveMap, cachedById]);

  const compareIdSet = useMemo(() => new Set(compareIds), [compareIds]);
  const loadingMissing = missingOrStaleIds.length > 0;

  const toggleVilla = useCallback((villa: RankedVilla) => {
    setCachedById((prev) => ({ ...prev, [villa.publicId]: villa }));
    setCompareIds((prev) => {
      if (prev.includes(villa.publicId)) {
        const next = prev.filter((id) => id !== villa.publicId);
        if (next.length < 2) setIsModalOpen(false);
        return next;
      }
      if (prev.length >= MAX_COMPARE_VILLAS) return prev;
      return [...prev, villa.publicId];
    });
  }, []);

  const removeVilla = useCallback((publicId: string) => {
    setCompareIds((prev) => {
      const next = prev.filter((id) => id !== publicId);
      if (next.length < 2) setIsModalOpen(false);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setCompareIds([]);
    setIsModalOpen(false);
  }, []);

  return {
    compareIds,
    compareIdSet,
    comparedVillas,
    isModalOpen,
    setIsModalOpen,
    loadingMissing,
    isFull: compareIds.length >= MAX_COMPARE_VILLAS,
    toggleVilla,
    removeVilla,
    clearAll,
    hydrated,
  };
}
