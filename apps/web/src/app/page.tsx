'use client';

import { List, Map as MapIcon } from 'lucide-react';
import type { FormEvent } from 'react';
import { useCallback, useEffect, useState } from 'react';

import { CompareFloatingBar } from '@/components/CompareFloatingBar';
import { CompareVillasModal } from '@/components/CompareVillasModal';
import { HomeHeroView } from '@/components/HomeHeroView';
import { KordanMapLibrePane } from '@/components/KordanMapLibrePane';
import { MoreFiltersModal } from '@/components/MoreFiltersModal';
import { SearchFilterBar } from '@/components/SearchFilterBar';
import { TorobHeader } from '@/components/TorobHeader';
import { VillaCard } from '@/components/VillaCard';
import { VillaDossierDrawer } from '@/components/VillaDossierDrawer';
import { useCompareShortlist } from '@/hooks/useCompareShortlist';
import { compileNaturalIntent, fetchVillaById, searchVillas } from '@/lib/api-client';
import { formatMillionLabel, toFaDigits } from '@/lib/format-fa';
import {
  addDaysIso,
  diffDaysIso,
  getDefaultUpcomingWeekend,
  isValidIsoDate,
} from '@/lib/jalali-dates';
import type {
  CompiledIntentResponse,
  PropertyType,
  RankedVilla,
  ResolvedDatesInfo,
  SortMode,
  StayDayType,
  SubregionStat,
  VillaSearchParams,
} from '@/lib/types';

function createDefaultParams(): VillaSearchParams {
  const wknd = getDefaultUpcomingWeekend();
  return {
    guests: 4,
    adults: 4,
    childrenUnder5: 0,
    nights: wknd.nights,
    isWeekend: true,
    dayType: 'weekend',
    checkIn: wknd.checkIn,
    checkOut: wknd.checkOut,
    sortMode: 'smart',
    requireVerifiedWarmPool: false,
    requireAsphaltRoad: false,
    requireSignal4g: false,
    requireNoStairs: false,
    onlyInstantBook: false,
    onlyAvailable: true,
  };
}

function parseParamsFromUrl(
  sp: URLSearchParams,
  baseDefaults: VillaSearchParams = createDefaultParams(),
): {
  screen: 'home' | 'results';
  params: VillaSearchParams;
  villaId: string | null;
  query: string;
} {
  const view = sp.get('view');
  const region = sp.get('region') || undefined;
  const villaId = sp.get('villa');
  const query = sp.get('q') ?? '';

  const adults = Math.min(20, Math.max(1, Number(sp.get('adults')) || baseDefaults.adults!));
  const childrenUnder5 = Math.min(10, Math.max(0, Number(sp.get('children')) || 0));

  const urlCheckIn = sp.get('checkIn');
  const urlCheckOut = sp.get('checkOut');
  const hasValidCheckIn = isValidIsoDate(urlCheckIn);
  const hasValidCheckOut = isValidIsoDate(urlCheckOut);

  let nights = Math.min(14, Math.max(1, Number(sp.get('nights')) || baseDefaults.nights));
  let checkIn = baseDefaults.checkIn;
  let checkOut = baseDefaults.checkOut;

  if (hasValidCheckIn) {
    checkIn = urlCheckIn;
    if (hasValidCheckOut) {
      const diff = diffDaysIso(urlCheckIn, urlCheckOut);
      if (diff >= 1 && diff <= 14) {
        nights = diff;
        checkOut = urlCheckOut;
      } else {
        checkOut = addDaysIso(urlCheckIn, nights);
      }
    } else {
      checkOut = addDaysIso(urlCheckIn, nights);
    }
  } else if (nights !== baseDefaults.nights && checkIn) {
    checkOut = addDaysIso(checkIn, nights);
  }

  const rawDayType = sp.get('dayType');
  const dayType: StayDayType =
    rawDayType === 'weekday' ||
    rawDayType === 'weekend' ||
    rawDayType === 'mixed' ||
    rawDayType === 'peak'
      ? rawDayType
      : 'weekend';

  const rawBudget = Number(sp.get('budget'));
  const maxBudgetToman = Number.isFinite(rawBudget) && rawBudget > 0 ? rawBudget : undefined;

  const rawSort = sp.get('sort');
  const sortMode: SortMode =
    rawSort === 'smart' || rawSort === 'lowest_real' || rawSort === 'bait_trap' ? rawSort : 'smart';

  const rawType = sp.get('type');
  const propertyType: PropertyType | undefined =
    rawType === 'villa' || rawType === 'cabin' || rawType === 'duplex' || rawType === 'garden_villa'
      ? rawType
      : undefined;

  const rawAmenities = sp.get('amenities');
  const amenities = rawAmenities ? rawAmenities.split(',').filter(Boolean) : undefined;
  const rawEvidence = sp.get('evidence');
  const evidenceTerms = rawEvidence ? rawEvidence.split('|').filter(Boolean) : undefined;
  const rawBeds = Number(sp.get('beds'));
  const minBedrooms =
    Number.isInteger(rawBeds) && rawBeds >= 1 && rawBeds <= 10 ? rawBeds : undefined;

  const hasFilterParam = Boolean(
    region ||
    maxBudgetToman ||
    propertyType ||
    minBedrooms ||
    (amenities && amenities.length > 0) ||
    (evidenceTerms && evidenceTerms.length > 0) ||
    sp.get('pool') === '1' ||
    sp.get('asphalt') === '1' ||
    sp.get('signal') === '1' ||
    sp.get('nostairs') === '1' ||
    sp.get('instant') === '1' ||
    sp.get('safe') === '1' ||
    query,
  );

  const isResultsScreen = view === 'results' || hasFilterParam;

  // Never let leftover URL params (?nights=3&checkOut=...) pollute the Home screen.
  if (!isResultsScreen) {
    return {
      screen: 'home',
      villaId,
      query: '',
      params: baseDefaults,
    };
  }

  return {
    screen: 'results',
    villaId,
    query,
    params: {
      ...baseDefaults,
      adults,
      childrenUnder5,
      guests: Math.min(20, adults + childrenUnder5),
      nights,
      dayType,
      isWeekend: dayType !== 'weekday',
      checkIn,
      checkOut,
      maxBudgetToman,
      subregion: region,
      sortMode,
      propertyType,
      minBedrooms,
      amenities,
      evidenceTerms,
      requireVerifiedWarmPool: sp.get('pool') === '1',
      requireAsphaltRoad: sp.get('asphalt') === '1',
      requireSignal4g: sp.get('signal') === '1',
      requireNoStairs: sp.get('nostairs') === '1',
      onlyInstantBook: sp.get('instant') === '1',
      onlyVerifiedSafe: sp.get('safe') === '1',
    },
  };
}

function writeStateToUrl(
  screen: 'home' | 'results',
  params: VillaSearchParams,
  villaId: string | null,
  queryText: string,
  compareIds: readonly string[],
  push = false,
): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const sp = url.searchParams;

  for (const key of [
    'view',
    'region',
    'adults',
    'children',
    'nights',
    'dayType',
    'checkIn',
    'checkOut',
    'budget',
    'sort',
    'type',
    'amenities',
    'evidence',
    'pool',
    'asphalt',
    'signal',
    'nostairs',
    'instant',
    'safe',
    'beds',
    'villa',
    'compare',
    'q',
  ]) {
    sp.delete(key);
  }

  const freshDefaults = createDefaultParams();

  if (screen === 'home') {
    if (villaId) sp.set('villa', villaId);
    if (compareIds.length > 0) sp.set('compare', compareIds.join(','));
    const nextHomeHref = url.toString();
    if (nextHomeHref === window.location.href) return;
    if (push) window.history.pushState({}, '', nextHomeHref);
    else window.history.replaceState({}, '', nextHomeHref);
    return;
  }

  sp.set('view', 'results');
  if (params.subregion) sp.set('region', params.subregion);
  const childrenUnder5 = params.childrenUnder5 ?? 0;
  const adults = params.adults ?? Math.max(1, params.guests - childrenUnder5);
  if (adults !== 4) sp.set('adults', String(adults));
  if (childrenUnder5 > 0) sp.set('children', String(childrenUnder5));
  if (params.nights !== 2) sp.set('nights', String(params.nights));
  if (params.checkIn && params.checkIn !== freshDefaults.checkIn) {
    sp.set('checkIn', params.checkIn);
  }
  if (params.checkOut && params.checkOut !== freshDefaults.checkOut) {
    sp.set('checkOut', params.checkOut);
  }
  const dayType = params.dayType ?? (params.isWeekend ? 'weekend' : 'weekday');
  if (dayType !== 'weekend') sp.set('dayType', dayType);
  if (params.maxBudgetToman) sp.set('budget', String(params.maxBudgetToman));
  if (params.sortMode !== 'smart') sp.set('sort', params.sortMode);
  if (params.propertyType) sp.set('type', params.propertyType);
  if (params.amenities && params.amenities.length > 0) {
    sp.set('amenities', params.amenities.join(','));
  }
  if (params.evidenceTerms && params.evidenceTerms.length > 0) {
    sp.set('evidence', params.evidenceTerms.join('|'));
  }
  if (params.requireVerifiedWarmPool) sp.set('pool', '1');
  if (params.requireAsphaltRoad) sp.set('asphalt', '1');
  if (params.requireSignal4g) sp.set('signal', '1');
  if (params.requireNoStairs) sp.set('nostairs', '1');
  if (params.onlyInstantBook) sp.set('instant', '1');
  if (params.onlyVerifiedSafe) sp.set('safe', '1');
  if (params.minBedrooms) sp.set('beds', String(params.minBedrooms));
  if (queryText.trim()) sp.set('q', queryText.trim());
  if (villaId) sp.set('villa', villaId);
  if (compareIds.length > 0) sp.set('compare', compareIds.join(','));

  const nextHref = url.toString();
  if (nextHref === window.location.href) return;
  if (push) window.history.pushState({}, '', nextHref);
  else window.history.replaceState({}, '', nextHref);
}

export default function HomePage() {
  const [screen, setScreen] = useState<'home' | 'results'>('home');
  const [isNight, setIsNight] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'map'>('list');
  const [mapExpanded, setMapExpanded] = useState(false);
  const [params, setParams] = useState<VillaSearchParams>(() => createDefaultParams());
  const [queryText, setQueryText] = useState('');
  const [compiledIntent, setCompiledIntent] = useState<CompiledIntentResponse | null>(null);
  const [villas, setVillas] = useState<RankedVilla[]>([]);
  const [nearMatches, setNearMatches] = useState<RankedVilla[]>([]);
  const [subregionStats, setSubregionStats] = useState<SubregionStat[]>([]);
  const [resolvedDates, setResolvedDates] = useState<ResolvedDatesInfo | null>(null);
  const [selectedVillaId, setSelectedVillaId] = useState<string | null>(null);
  const [dossierVillaId, setDossierVillaId] = useState<string | null>(null);
  const [fetchedSingleState, setFetchedSingleState] = useState<{
    id: string;
    villa: RankedVilla | null;
  }>({ id: '', villa: null });
  const [isCompiling, setIsCompiling] = useState(false);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [mapHasBottomOverlay, setMapHasBottomOverlay] = useState(false);
  const [urlHydrated, setUrlHydrated] = useState(false);
  const [lastFetch, setLastFetch] = useState<{ key: string; error: string | null }>({
    key: '',
    error: null,
  });

  const compare = useCompareShortlist(villas, nearMatches, params);

  const requestKey = JSON.stringify(params);
  const isLoading = lastFetch.key !== requestKey;
  const errorMsg = lastFetch.error;

  const activeDayType: StayDayType = params.dayType ?? (params.isWeekend ? 'weekend' : 'weekday');

  // Hydrate full shareable search & open villa state from URL query string.
  useEffect(() => {
    const syncFromUrl = () => {
      const parsed = parseParamsFromUrl(new URLSearchParams(window.location.search));
      setScreen(parsed.screen);
      setParams(parsed.params);
      setQueryText(parsed.query);
      setDossierVillaId(parsed.villaId);
      setUrlHydrated(true);
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  // Keep shareable URL synchronized with active search filters, opened villa Drawer, and ?compare=.
  useEffect(() => {
    if (!urlHydrated || !compare.hydrated) return;
    writeStateToUrl(screen, params, dossierVillaId, queryText, compare.compareIds, false);
  }, [
    urlHydrated,
    compare.hydrated,
    screen,
    params,
    dossierVillaId,
    queryText,
    compare.compareIds,
  ]);

  const navigateScreen = useCallback(
    (nextScreen: 'home' | 'results', region?: string) => {
      if (nextScreen === 'home') {
        const fresh = createDefaultParams();
        setScreen('home');
        setCompiledIntent(null);
        setQueryText('');
        setDossierVillaId(null);
        setParams(fresh);
        writeStateToUrl('home', fresh, null, '', compare.compareIds, true);
        return;
      }
      setScreen('results');
      const nextParams = { ...params, subregion: region, bbox: undefined };
      writeStateToUrl('results', nextParams, dossierVillaId, queryText, compare.compareIds, true);
    },
    [params, dossierVillaId, queryText, compare.compareIds],
  );

  useEffect(() => {
    document.documentElement.classList.toggle('torob-night', isNight);
  }, [isNight]);

  useEffect(() => {
    let cancelled = false;
    void searchVillas(params)
      .then(({ data }) => {
        if (cancelled) return;
        setVillas(data.villas);
        setNearMatches(data.nearMatches ?? []);
        setSubregionStats(data.subregionStats ?? []);
        setResolvedDates(data.resolvedDates ?? null);
        setLastFetch({ key: requestKey, error: null });
        if (data.villas.length > 0) {
          setSelectedVillaId((prev) =>
            prev && data.villas.some((v) => v.publicId === prev) ? prev : data.villas[0].publicId,
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLastFetch({
            key: requestKey,
            error: 'اتصال به سرویس جستجو برقرار نشد. لطفاً وضعیت سرور را بررسی کنید.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [params, requestKey]);

  // Keep opened Drawer synced with fresh evaluated pricing even when loaded directly via shared URL.
  const matchedDrawerVilla =
    (dossierVillaId
      ? (villas.find((v) => v.publicId === dossierVillaId) ??
        nearMatches.find((v) => v.publicId === dossierVillaId))
      : null) ?? null;

  useEffect(() => {
    if (!dossierVillaId || matchedDrawerVilla) return;
    let cancelled = false;
    const targetId = dossierVillaId;
    void fetchVillaById(targetId, {
      guests: params.guests,
      adults: params.adults,
      childrenUnder5: params.childrenUnder5,
      nights: params.nights,
      isWeekend: params.isWeekend,
      dayType: activeDayType,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
    })
      .then((villa) => {
        if (!cancelled) setFetchedSingleState({ id: targetId, villa });
      })
      .catch(() => {
        if (!cancelled) setFetchedSingleState({ id: targetId, villa: null });
      });
    return () => {
      cancelled = true;
    };
  }, [
    dossierVillaId,
    matchedDrawerVilla,
    params.guests,
    params.adults,
    params.childrenUnder5,
    params.nights,
    params.isWeekend,
    activeDayType,
    params.checkIn,
    params.checkOut,
  ]);

  const dossierVilla =
    matchedDrawerVilla ??
    (dossierVillaId && fetchedSingleState.id === dossierVillaId ? fetchedSingleState.villa : null);

  const updateParams = useCallback((patch: Partial<VillaSearchParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const runNaturalSearch = useCallback(async (raw: string) => {
    const cleaned = raw.trim();
    setScreen('results');
    if (!cleaned) return;
    setIsCompiling(true);
    try {
      const compiled = await compileNaturalIntent(cleaned);
      const freshBase = createDefaultParams();
      setCompiledIntent(compiled);
      setParams({
        ...freshBase,
        guests: compiled.guests,
        adults: compiled.adults,
        childrenUnder5: compiled.childrenUnder5,
        nights: compiled.nights,
        isWeekend: compiled.isWeekend,
        dayType: compiled.dayType,
        checkIn: compiled.checkIn ?? freshBase.checkIn,
        checkOut: compiled.checkOut ?? freshBase.checkOut,
        maxBudgetToman: compiled.maxBudgetToman,
        subregion: compiled.subregion,
        propertyType: compiled.propertyType,
        vibe: compiled.vibe,
        amenities: compiled.amenities.length > 0 ? compiled.amenities : undefined,
        evidenceTerms:
          compiled.evidenceTerms && compiled.evidenceTerms.length > 0
            ? compiled.evidenceTerms
            : undefined,
        bbox: undefined,
        requireVerifiedWarmPool: compiled.requireVerifiedWarmPool,
        requireAsphaltRoad: compiled.requireAsphaltRoad,
        requireSignal4g: compiled.requireSignal4g,
        requireNoStairs: compiled.requireNoStairs,
        onlyInstantBook: compiled.onlyInstantBook,
        onlyVerifiedSafe: compiled.onlyVerifiedSafe,
        minBedrooms: compiled.minBedrooms,
      });
    } catch {
      setLastFetch((prev) => ({
        ...prev,
        error: 'تحلیل متن جستجو با خطا مواجه شد؛ فیلترهای دستی همچنان فعال هستند.',
      }));
    } finally {
      setIsCompiling(false);
    }
  }, []);

  const handleCompileSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runNaturalSearch(queryText);
  };

  const handleQuickPrompt = (prompt: string) => {
    setQueryText(prompt);
    void runNaturalSearch(prompt);
  };

  const handlePickSubregion = useCallback(
    (subregion?: string) => {
      setCompiledIntent(null);
      if (screen === 'home') {
        const fresh = { ...createDefaultParams(), subregion, bbox: undefined };
        setParams(fresh);
        setScreen('results');
        writeStateToUrl('results', fresh, dossierVillaId, '', compare.compareIds, true);
        return;
      }
      setParams((prev) => ({ ...prev, subregion, bbox: undefined }));
      navigateScreen('results', subregion);
    },
    [screen, dossierVillaId, compare.compareIds, navigateScreen],
  );

  const handlePickCategory = (category: PropertyType | 'all') => {
    setCompiledIntent(null);
    setParams({
      ...createDefaultParams(),
      propertyType: category === 'all' ? undefined : category,
    });
    setScreen('results');
  };

  const handleResetFilters = () => {
    setCompiledIntent(null);
    setQueryText('');
    setParams(createDefaultParams());
  };

  const handleResetAdvancedFilters = () => {
    setParams((prev) => ({
      ...prev,
      propertyType: undefined,
      minBedrooms: undefined,
      amenities: undefined,
      onlyVerifiedSafe: false,
      requireAsphaltRoad: false,
      requireNoStairs: false,
      requireSignal4g: false,
    }));
  };

  const extraAmenitiesCount = (params.amenities ?? []).filter(
    (a) => a !== 'jacuzzi' && a !== 'billiards',
  ).length;
  const advancedFiltersCount =
    (params.propertyType && params.propertyType !== 'cabin' ? 1 : 0) +
    (params.minBedrooms ? 1 : 0) +
    (params.onlyVerifiedSafe ? 1 : 0) +
    (params.requireAsphaltRoad ? 1 : 0) +
    (params.requireSignal4g ? 1 : 0) +
    (params.requireNoStairs ? 1 : 0) +
    extraAmenitiesCount;

  // Baymard Recovery Empty State: pinpoint the single most restrictive filter to relax in 1 click.
  const recoveryAction: { label: string; apply: () => void } | null = params.maxBudgetToman
    ? {
        label: `حذف سقف بودجه ${formatMillionLabel(params.maxBudgetToman)}`,
        apply: () => updateParams({ maxBudgetToman: undefined }),
      }
    : params.bbox
      ? {
          label: 'حذف محدودیت کادر نقشه',
          apply: () => updateParams({ bbox: undefined }),
        }
      : params.subregion
        ? {
            label: `جستجو در کل محور کردان (به‌جای ${params.subregion})`,
            apply: () => updateParams({ subregion: undefined }),
          }
        : params.onlyInstantBook
          ? {
              label: 'نمایش اقامتگاه‌های غیرفوری هم',
              apply: () => updateParams({ onlyInstantBook: false }),
            }
          : null;

  const handleOpenDossier = useCallback((villa: RankedVilla) => {
    setDossierVillaId(villa.publicId);
  }, []);

  return (
    <div
      className={
        screen === 'results'
          ? 'h-screen flex flex-col overflow-hidden'
          : 'min-h-screen flex flex-col'
      }
    >
      <TorobHeader
        isNight={isNight}
        showSearch={screen === 'results'}
        queryText={queryText}
        isCompiling={isCompiling}
        subregionStats={subregionStats}
        compareCount={compare.compareIds.length}
        onOpenCompare={() => compare.setIsModalOpen(true)}
        onQueryTextChange={setQueryText}
        onCompileSubmit={handleCompileSubmit}
        onQuickPrompt={handleQuickPrompt}
        onSelectRegion={handlePickSubregion}
        onGoHome={() => navigateScreen('home')}
        onToggleTheme={() => setIsNight((n) => !n)}
      />

      {screen === 'home' ? (
        <HomeHeroView
          queryText={queryText}
          isCompiling={isCompiling}
          villas={villas}
          subregionStats={subregionStats}
          guests={params.guests}
          nights={params.nights}
          dayType={activeDayType}
          jalaliRangeLabel={resolvedDates?.jalaliRangeLabel}
          onQueryTextChange={setQueryText}
          onSubmitSearch={handleCompileSubmit}
          onQuickPrompt={handleQuickPrompt}
          onPickSubregion={handlePickSubregion}
          onPickCategory={handlePickCategory}
          onOpenDossier={handleOpenDossier}
        />
      ) : (
        <>
          <SearchFilterBar
            params={params}
            subregionStats={subregionStats}
            compiledIntent={compiledIntent}
            advancedFiltersCount={advancedFiltersCount}
            onOpenMoreFilters={() => setMoreFiltersOpen(true)}
            onUpdateParams={updateParams}
            onClearIntent={handleResetFilters}
          />

          {/* Full-Viewport Edge-to-Edge Split Screen */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
            <main
              className={`${
                mobilePane === 'map'
                  ? 'hidden'
                  : mapExpanded
                    ? 'block lg:hidden'
                    : 'block lg:col-span-7 xl:col-span-7'
              } h-full overflow-y-auto px-4 sm:px-6 py-4 space-y-3.5 border-e border-[var(--t-border-divider)]`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="text-sm sm:text-base font-extrabold text-[var(--t-text-main)] m-0 tabular-fa">
                  {toFaDigits(villas.length)} اقامتگاه منطبق در{' '}
                  {params.subregion ? `محدوده ${params.subregion}` : 'محور کردان و سهیلیه'}
                </h1>
                <span className="text-xs text-[var(--t-text-sec)]">
                  قیمت نهایی با نفر اضافه و کارمزد
                </span>
              </div>

              {isCompiling && (
                <div className="p-3 rounded-xl bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] text-xs font-medium">
                  در حال اعمال فیلترها...
                </div>
              )}

              {params.sortMode === 'bait_trap' && (
                <div className="p-3 rounded-xl bg-[var(--t-status-critical-bg)] border border-[var(--t-color-brand-red)]/20 text-xs text-[var(--t-status-critical-text)] leading-relaxed">
                  مرتب‌سازی بر اساس قیمت پایه تبلیغاتی (بدون نفر اضافه و کارمزد).
                </div>
              )}

              {errorMsg && (
                <div className="p-4 rounded-2xl bg-[var(--t-status-critical-bg)] text-[var(--t-status-critical-text)] text-xs">
                  {errorMsg}
                </div>
              )}

              {isLoading && villas.length === 0 ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-44 rounded-2xl bg-[var(--t-bg-fog)] border border-[var(--t-border-divider)] animate-pulse"
                    />
                  ))}
                </div>
              ) : !isLoading && !errorMsg && villas.length === 0 && nearMatches.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[var(--t-bg-fog)] border border-[var(--t-border-divider)] text-center space-y-3">
                  <p className="text-sm font-bold text-[var(--t-text-main)] m-0">
                    اقامتگاهی با این ترکیب فیلترها پیدا نشد.
                  </p>
                  <p className="text-xs text-[var(--t-text-sec)] m-0">
                    سخت‌ترین فیلتر فعلی را بردارید یا همه اقامتگاه‌ها را ببینید.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {recoveryAction && (
                      <button
                        type="button"
                        onClick={recoveryAction.apply}
                        className="cursor-pointer min-h-[40px] px-4 rounded-xl bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] text-white text-xs font-bold transition-colors"
                      >
                        {recoveryAction.label}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className={`cursor-pointer min-h-[40px] px-4 rounded-xl text-xs font-bold transition-colors ${
                        recoveryAction
                          ? 'border border-[var(--t-border-default)] bg-[var(--t-bg-sunken)] text-[var(--t-text-main)] hover:bg-[var(--t-bg-bright)]'
                          : 'bg-[var(--t-action-red-bg)] text-white'
                      }`}
                    >
                      نمایش همه اقامتگاه‌ها
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pb-24 lg:pb-16">
                  {villas.map((v) => (
                    <VillaCard
                      key={v.publicId}
                      villa={v}
                      nights={params.nights}
                      guests={params.guests}
                      showBaitPrice={params.sortMode === 'bait_trap'}
                      isSelected={selectedVillaId === v.publicId}
                      isCompared={compare.compareIdSet.has(v.publicId)}
                      compareDisabled={compare.isFull}
                      onHover={setSelectedVillaId}
                      onOpenDossier={handleOpenDossier}
                      onToggleCompare={compare.toggleVilla}
                    />
                  ))}

                  {nearMatches.length > 0 && (
                    <section className="pt-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--t-border-divider)]">
                        <h2 className="text-sm font-extrabold text-[var(--t-text-main)] m-0">
                          گزینه‌های نزدیک به جستجو
                        </h2>
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="cursor-pointer text-xs font-bold text-[var(--t-color-brand-red)] shrink-0"
                        >
                          حذف فیلترها
                        </button>
                      </div>
                      {nearMatches.map((v) => (
                        <VillaCard
                          key={`near:${v.publicId}`}
                          villa={v}
                          nights={params.nights}
                          guests={params.guests}
                          isSelected={selectedVillaId === v.publicId}
                          isCompared={compare.compareIdSet.has(v.publicId)}
                          compareDisabled={compare.isFull}
                          onHover={setSelectedVillaId}
                          onOpenDossier={handleOpenDossier}
                          onToggleCompare={compare.toggleVilla}
                        />
                      ))}
                    </section>
                  )}
                </div>
              )}
            </main>

            <aside
              className={`${
                mobilePane === 'list' ? 'hidden lg:block' : 'block'
              } ${mapExpanded ? 'lg:col-span-12' : 'lg:col-span-5 xl:col-span-5'} h-full min-h-0`}
            >
              <KordanMapLibrePane
                villas={villas.length > 0 ? villas : nearMatches}
                subregionStats={subregionStats}
                selectedVillaId={selectedVillaId}
                subregion={params.subregion}
                maxBudgetToman={params.maxBudgetToman}
                isNight={isNight}
                isExpanded={mapExpanded}
                onToggleExpand={() => setMapExpanded((e) => !e)}
                onOpenDossier={handleOpenDossier}
                onHoverVilla={setSelectedVillaId}
                onSelectSubregion={handlePickSubregion}
                onApplyBboxFilter={(bbox) => updateParams({ bbox })}
                onApplyBudget={(maxBudgetToman) => updateParams({ maxBudgetToman })}
                onBottomOverlayChange={setMapHasBottomOverlay}
                hasActiveBbox={Boolean(params.bbox)}
              />
            </aside>
          </div>

          {/* Mobile List/Map Toggle Pill */}
          <nav
            aria-label="تغییر نمای موبایل"
            className="lg:hidden fixed bottom-5 inset-x-0 z-30 flex justify-center pointer-events-none"
          >
            <div
              style={{ boxShadow: 'var(--t-shadow-lg)' }}
              className="pointer-events-auto p-1 rounded-full bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] flex items-center gap-1"
            >
              <button
                type="button"
                onClick={() => setMobilePane('list')}
                className={`cursor-pointer h-9 px-4 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                  mobilePane === 'list'
                    ? 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)]'
                    : 'opacity-80'
                }`}
              >
                <List className="w-3.5 h-3.5" aria-hidden="true" />
                <span>فهرست</span>
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('map')}
                className={`cursor-pointer h-9 px-4 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                  mobilePane === 'map'
                    ? 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)]'
                    : 'opacity-80'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>نقشه</span>
              </button>
            </div>
          </nav>
        </>
      )}

      <MoreFiltersModal
        open={moreFiltersOpen}
        params={params}
        matchedCount={villas.length}
        onUpdateParams={updateParams}
        onResetAdvanced={handleResetAdvancedFilters}
        onClose={() => setMoreFiltersOpen(false)}
      />

      <VillaDossierDrawer
        villa={dossierVilla}
        params={params}
        isCompared={dossierVilla ? compare.compareIdSet.has(dossierVilla.publicId) : false}
        compareDisabled={compare.isFull}
        onToggleCompare={compare.toggleVilla}
        onUpdateParams={updateParams}
        onClose={() => setDossierVillaId(null)}
      />

      {/* Mobile Mutual Exclusion: previewVilla > BudgetSlider > CompareFloatingBar */}
      <CompareFloatingBar
        villas={compare.comparedVillas}
        hiddenOnMobile={
          Boolean(dossierVilla) ||
          compare.isModalOpen ||
          (screen === 'results' && mobilePane === 'map' && mapHasBottomOverlay)
        }
        onOpenModal={() => compare.setIsModalOpen(true)}
        onRemove={compare.removeVilla}
        onClear={compare.clearAll}
      />

      <CompareVillasModal
        open={compare.isModalOpen}
        villas={compare.comparedVillas}
        nights={params.nights}
        guests={params.guests}
        jalaliRangeLabel={resolvedDates?.jalaliRangeLabel}
        loading={compare.loadingMissing}
        onRemove={compare.removeVilla}
        onOpenDossier={(villa) => {
          compare.setIsModalOpen(false);
          handleOpenDossier(villa);
        }}
        onClose={() => compare.setIsModalOpen(false)}
      />
    </div>
  );
}
