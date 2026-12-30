'use client';

import type { FormEvent } from 'react';
import { useCallback, useEffect, useState } from 'react';

import { IntentSearchRibbon } from '@/components/IntentSearchRibbon';
import { KordanMapLibrePane } from '@/components/KordanMapLibrePane';
import { TechInspectorDialog } from '@/components/TechInspectorDialog';
import { TorobHeader } from '@/components/TorobHeader';
import { VillaComparisonRow } from '@/components/VillaComparisonRow';
import { VillaDossierDrawer } from '@/components/VillaDossierDrawer';
import { compileNaturalIntent, fetchCorridorOsmGeoJson, searchVillas } from '@/lib/api-client';
import { toFaDigits } from '@/lib/format-fa';
import type { PipelineSummary, RankedVilla, VillaSearchParams } from '@/lib/types';

const DEFAULT_PARAMS: VillaSearchParams = {
  guests: 6,
  nights: 2,
  isWeekend: true,
  maxBudgetToman: 19_000_000,
  sortMode: 'smart',
  requireVerifiedWarmPool: true,
  requireAsphaltRoad: true,
  requireSignal4g: false,
  requireNoStairs: false,
};

export default function HomePage() {
  const [isNight, setIsNight] = useState(false);
  const [viewMode, setViewMode] = useState<'split' | 'map'>('split');
  const [params, setParams] = useState<VillaSearchParams>(DEFAULT_PARAMS);
  const [queryText, setQueryText] = useState(
    '۶ نفریم پنجشنبه و جمعه، استخر آبگرم واقعی، مسیر آسفالت بدون خاکی و زیر ۱۹ میلیون',
  );
  const [activePreset, setActivePreset] = useState<'party' | 'workation' | 'elderly' | null>(
    'party',
  );
  const [villas, setVillas] = useState<RankedVilla[]>([]);
  const [summary, setSummary] = useState<PipelineSummary | null>(null);
  const [corridorGeoJson, setCorridorGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);
  const [selectedVillaId, setSelectedVillaId] = useState<string | null>(null);
  const [dossierVilla, setDossierVilla] = useState<RankedVilla | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [tookMs, setTookMs] = useState<number>(0);
  const [lastFetch, setLastFetch] = useState<{ key: string; error: string | null }>({
    key: '',
    error: null,
  });
  const [isCompiling, setIsCompiling] = useState(false);

  const requestKey = JSON.stringify(params);
  const isLoading = lastFetch.key !== requestKey;
  const errorMsg = lastFetch.error;

  useEffect(() => {
    document.documentElement.classList.toggle('torob-night', isNight);
  }, [isNight]);

  useEffect(() => {
    void fetchCorridorOsmGeoJson()
      .then(setCorridorGeoJson)
      .catch(() => setCorridorGeoJson({ type: 'FeatureCollection', features: [] }));
  }, []);

  useEffect(() => {
    let cancelled = false;

    void searchVillas(params)
      .then(({ data, tookMs: elapsed }) => {
        if (cancelled) return;
        setVillas(data.villas);
        setSummary(data.pipelineSummary);
        setTookMs(elapsed);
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
            error: 'اتصال به سرویس API برقرار نشد. مطمئن شوید سرور NestJS روی پورت ۳۰۰۱ فعال است.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [params, requestKey]);

  const updateParams = useCallback((patch: Partial<VillaSearchParams>) => {
    setActivePreset(null);
    setParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCompileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    setIsCompiling(true);
    try {
      const compiled = await compileNaturalIntent(queryText);
      setActivePreset(null);
      setParams((prev) => ({
        ...prev,
        guests: compiled.guests,
        nights: compiled.nights,
        isWeekend: compiled.isWeekend,
        maxBudgetToman: compiled.maxBudgetToman,
        subregion: compiled.subregion,
        bbox: compiled.subregion && compiled.subregion !== prev.subregion ? undefined : prev.bbox,
        requireVerifiedWarmPool: compiled.requireVerifiedWarmPool,
        requireAsphaltRoad: compiled.requireAsphaltRoad,
        requireSignal4g: compiled.requireSignal4g,
        requireNoStairs: compiled.requireNoStairs,
      }));
    } catch {
      setLastFetch({
        key: requestKey,
        error: 'تحلیل نیت فارسی با خطای شبکه مواجه شد؛ لطفاً اتصال API را بررسی کنید.',
      });
    } finally {
      setIsCompiling(false);
    }
  };

  const applyPreset = (preset: 'party' | 'workation' | 'elderly') => {
    setActivePreset(preset);
    if (preset === 'party') {
      setQueryText(
        '۶ نفریم پنجشنبه و جمعه، استخر آبگرم واقعی، مسیر آسفالت بدون خاکی و زیر ۱۹ میلیون',
      );
      setParams(DEFAULT_PARAMS);
    } else if (preset === 'workation') {
      setQueryText('۳ نفر وسط هفته برای دورکاری، اینترنت ۴G پایدار و برق بدون قطعی');
      setParams({
        guests: 3,
        nights: 2,
        isWeekend: false,
        maxBudgetToman: 14_000_000,
        subregion: undefined,
        bbox: undefined,
        sortMode: 'smart',
        requireVerifiedWarmPool: true,
        requireAsphaltRoad: true,
        requireSignal4g: true,
        requireNoStairs: false,
      });
    } else {
      setQueryText('۵ نفر خانوادگی همراه سالمند، ویلای همکف بدون پله و آسفالت تا پارکینگ');
      setParams({
        guests: 5,
        nights: 2,
        isWeekend: true,
        maxBudgetToman: 18_000_000,
        subregion: undefined,
        bbox: undefined,
        sortMode: 'smart',
        requireVerifiedWarmPool: true,
        requireAsphaltRoad: true,
        requireSignal4g: false,
        requireNoStairs: true,
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TorobHeader
        isNight={isNight}
        onToggleTheme={() => setIsNight((n) => !n)}
        onOpenInspector={() => setInspectorOpen(true)}
      />

      <IntentSearchRibbon
        queryText={queryText}
        onQueryTextChange={setQueryText}
        onCompileSubmit={handleCompileSubmit}
        isCompiling={isCompiling}
        params={params}
        onUpdateParams={updateParams}
        onApplyPreset={applyPreset}
        activePreset={activePreset}
      />

      <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-8 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          {viewMode === 'split' && (
            <main className="lg:col-span-7 py-5">
              <div className="pb-4 border-b border-[var(--t-border-divider)] flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h1 className="text-lg sm:text-xl font-bold m-0 tabular-fa">
                    {toFaDigits(villas.length)} ویلای یکتا آماده مقایسه در محور کردان
                  </h1>
                  {summary && (
                    <p className="text-xs text-[var(--t-text-sec)] m-0 mt-1 tabular-fa">
                      پالایش از {toFaDigits(summary.metrics.rawListingsCrawled)} آگهی خام (دقت ادغام{' '}
                      {toFaDigits((summary.metrics.entityResolutionPrecision * 100).toFixed(1))}٪ و{' '}
                      {toFaDigits(summary.osmWaysCount)} معبر واقعی OpenStreetMap)
                    </p>
                  )}
                </div>
                <span className="text-xs text-[var(--t-text-sec)] tabular-fa">
                  محاسبه قطعی API: {toFaDigits(tookMs.toFixed(1))} میلی‌ثانیه
                </span>
              </div>

              {params.sortMode === 'bait_trap' && (
                <div className="my-4 p-3.5 rounded-lg bg-[var(--t-status-critical-bg)] border-s-2 border-[var(--t-action-red-bg)] text-xs text-[var(--t-status-critical-text)]">
                  <strong>حالت شبیه‌ساز تله سایت‌های سنتی فعال است:</strong> ترتیب زیر بر اساس کمترین
                  نرخ پایه تبلیغاتی است و نشان می‌دهد ارزان‌ترین ویترین چگونه با ظرفیت پایه مصنوعی ۲
                  نفر و کارمزد ۷.۵٪ به گران‌ترین پرداختی تبدیل می‌شود.
                </div>
              )}

              {errorMsg && (
                <div className="my-4 p-4 rounded-lg bg-[var(--t-status-critical-bg)] text-[var(--t-status-critical-text)] text-xs">
                  {errorMsg}
                </div>
              )}

              {isLoading && villas.length === 0 ? (
                <div className="py-12 text-center text-sm text-[var(--t-text-sec)]">
                  در حال محاسبه قیمت کل واقعی و بارگذاری هندسه مکانی...
                </div>
              ) : !isLoading && !errorMsg && villas.length === 0 ? (
                <div className="my-6 p-6 rounded-xl bg-[var(--t-bg-bright)] border border-[var(--t-border-divider)] text-center space-y-3">
                  <p className="text-sm font-semibold text-[var(--t-text-main)] m-0">
                    ویلایی با این ترکیب ظرفیت، محدوده یا کادر نقشه پیدا نشد.
                  </p>
                  <button
                    type="button"
                    onClick={() => applyPreset('party')}
                    style={{ background: 'var(--t-action-red-bg-gradient)' }}
                    className="cursor-pointer px-4 py-2 rounded-lg text-white text-xs font-semibold"
                  >
                    بازنشانی فیلترها و نمایش همه محور کردان
                  </button>
                </div>
              ) : (
                <div>
                  {villas.map((v) => (
                    <VillaComparisonRow
                      key={v.publicId}
                      villa={v}
                      nights={params.nights}
                      guests={params.guests}
                      isSelected={selectedVillaId === v.publicId}
                      onHover={setSelectedVillaId}
                      onOpenDossier={setDossierVilla}
                    />
                  ))}
                </div>
              )}
            </main>
          )}

          <aside
            className={`${
              viewMode === 'map' ? 'lg:col-span-12 block' : 'hidden lg:block lg:col-span-5'
            } py-5`}
          >
            <div
              className="sticky top-5"
              style={{ height: 'calc(100vh - 140px)', minHeight: '520px' }}
            >
              <KordanMapLibrePane
                villas={villas}
                corridorGeoJson={corridorGeoJson}
                selectedVillaId={selectedVillaId}
                subregion={params.subregion}
                isNight={isNight}
                onSelectVilla={setDossierVilla}
                onHoverVilla={setSelectedVillaId}
                onApplyBboxFilter={(bbox) => updateParams({ bbox })}
                hasActiveBbox={Boolean(params.bbox)}
              />
            </div>
          </aside>
        </div>
      </div>

      {/* Torob Liquid-Glass Segmented View Switcher (--t-segment-rail / --t-segment-lens) */}
      <nav
        aria-label="تغییر نمای صفحه"
        className="fixed bottom-5 inset-x-0 z-30 flex justify-center pointer-events-none"
      >
        <div
          style={{ background: 'var(--t-segment-rail)' }}
          className="pointer-events-auto p-1 rounded-full border border-[var(--t-border-default)] backdrop-blur-md flex items-center gap-1"
        >
          <button
            type="button"
            onClick={() => setViewMode('split')}
            style={
              viewMode === 'split'
                ? { background: 'var(--t-segment-lens)', boxShadow: 'var(--t-segment-lens-shadow)' }
                : undefined
            }
            className="cursor-pointer h-9 px-4 rounded-full text-xs font-semibold text-[var(--t-text-main)]"
          >
            فهرست و نقشه
          </button>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            style={
              viewMode === 'map'
                ? { background: 'var(--t-segment-lens)', boxShadow: 'var(--t-segment-lens-shadow)' }
                : undefined
            }
            className="cursor-pointer h-9 px-4 rounded-full text-xs font-semibold text-[var(--t-text-main)]"
          >
            نقشه کامل GIS
          </button>
        </div>
      </nav>

      <VillaDossierDrawer
        villa={dossierVilla}
        nights={params.nights}
        guests={params.guests}
        onClose={() => setDossierVilla(null)}
      />

      <TechInspectorDialog
        open={inspectorOpen}
        summary={summary}
        onClose={() => setInspectorOpen(false)}
      />
    </div>
  );
}
