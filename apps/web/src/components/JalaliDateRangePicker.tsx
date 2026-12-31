'use client';

import { CalendarDays, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { fetchCalendarMatrix } from '@/lib/api-client';
import { formatMapPrice, formatMillionLabel, toFaDigits } from '@/lib/format-fa';
import {
  addDaysIso,
  buildQuickDatePresets,
  buildRollingJalaliGrid,
  diffDaysIso,
  formatJalaliRangeFa,
  getTodayTehranIso,
  isIranWeekendIso,
} from '@/lib/jalali-dates';
import type {
  CalendarDayPrice,
  CalendarMatrixResponse,
  FlexibleDatePattern,
  StayDayType,
  VillaSearchParams,
} from '@/lib/types';

interface JalaliDateRangePickerProps {
  checkIn: string;
  checkOut: string;
  params: VillaSearchParams;
  onSelectRange: (
    next: {
      checkIn: string;
      checkOut: string;
      nights: number;
      dayType: StayDayType;
      isWeekend: boolean;
    },
    shouldClose?: boolean,
  ) => void;
}

const WEEKDAY_HEADERS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;
const FLEX_NIGHT_OPTIONS = [1, 2, 3, 4] as const;
const FLEX_PATTERNS: ReadonlyArray<{ id: FlexibleDatePattern; label: string }> = [
  { id: 'any', label: 'همه روزها' },
  { id: 'weekday', label: 'میان‌هفته' },
  { id: 'weekend', label: 'آخرهفته' },
];

function inferDayType(checkIn: string, checkOut: string, isPeak: boolean): StayDayType {
  if (isPeak) return 'peak';
  const nights = Math.max(1, diffDaysIso(checkIn, checkOut));
  let wknd = 0;
  let wkday = 0;
  for (let i = 0; i < nights; i++) {
    if (isIranWeekendIso(addDaysIso(checkIn, i))) wknd += 1;
    else wkday += 1;
  }
  if (wknd > 0 && wkday > 0) return 'mixed';
  return wknd > 0 ? 'weekend' : 'weekday';
}

function formatCompactCellPrice(amount: number): string {
  const rounded = Math.round(amount / 100_000) / 10;
  const formatted = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', '٫');
  return `${toFaDigits(formatted)}م`;
}

export function JalaliDateRangePicker({
  checkIn,
  checkOut,
  params,
  onSelectRange,
}: JalaliDateRangePickerProps) {
  const todayIso = useMemo(() => getTodayTehranIso(), []);
  const presets = useMemo(() => buildQuickDatePresets(todayIso), [todayIso]);
  const cells = useMemo(() => buildRollingJalaliGrid(todayIso), [todayIso]);

  const [mode, setMode] = useState<'exact' | 'flexible'>('exact');
  const [flexNights, setFlexNights] = useState<number>(() =>
    Math.min(4, Math.max(1, params.nights)),
  );
  const [flexPattern, setFlexPattern] = useState<FlexibleDatePattern>('any');
  const [draftStart, setDraftStart] = useState<string | null>(null);
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);
  const [matrixState, setMatrixState] = useState<{
    key: string;
    data: CalendarMatrixResponse | null;
  }>({ key: '', data: null });

  const effectiveNights = mode === 'flexible' ? flexNights : params.nights;
  const matrixRequestKey = useMemo(
    () =>
      JSON.stringify({
        guests: params.guests,
        adults: params.adults,
        childrenUnder5: params.childrenUnder5,
        nights: effectiveNights,
        subregion: params.subregion,
        bbox: params.bbox,
        maxBudgetToman: params.maxBudgetToman,
        propertyType: params.propertyType,
        minBedrooms: params.minBedrooms,
        onlyInstantBook: params.onlyInstantBook,
        onlyVerifiedSafe: params.onlyVerifiedSafe,
        requireVerifiedWarmPool: params.requireVerifiedWarmPool,
        requireAsphaltRoad: params.requireAsphaltRoad,
        requireSignal4g: params.requireSignal4g,
        requireNoStairs: params.requireNoStairs,
        amenities: params.amenities,
        pattern: flexPattern,
      }),
    [params, effectiveNights, flexPattern],
  );

  const isLoadingMatrix = matrixState.key !== matrixRequestKey;

  // Lazy fetch ONLY while this picker is mounted inside the open popover (debounced slightly).
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchCalendarMatrix(
        { ...params, nights: effectiveNights },
        flexPattern,
        controller.signal,
      )
        .then((data) => {
          if (!controller.signal.aborted) {
            setMatrixState({ key: matrixRequestKey, data });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setMatrixState((prev) => ({ key: matrixRequestKey, data: prev.data }));
          }
        });
    }, 90);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [matrixRequestKey, params, effectiveNights, flexPattern]);

  const matrix = matrixState.data;
  const dayPriceByIso = useMemo(() => {
    const map = new Map<string, CalendarDayPrice>();
    for (const d of matrix?.days ?? []) map.set(d.date, d);
    return map;
  }, [matrix]);

  const activeStart = draftStart ?? checkIn;
  const activeEnd = draftStart ? null : checkOut;

  const handleCellClick = (iso: string, isPeakHint: boolean) => {
    if (!draftStart) {
      setDraftStart(iso);
      return;
    }

    const diff = diffDaysIso(draftStart, iso);
    if (diff <= 0) {
      setDraftStart(iso);
      return;
    }

    const clampedNights = Math.min(14, diff);
    const finalOut = addDaysIso(draftStart, clampedNights);
    const dt = inferDayType(draftStart, finalOut, isPeakHint);
    setDraftStart(null);
    onSelectRange({
      checkIn: draftStart,
      checkOut: finalOut,
      nights: clampedNights,
      dayType: dt,
      isWeekend: dt !== 'weekday',
    });
  };

  const currentNights = Math.max(1, diffDaysIso(checkIn, checkOut));
  const focusedDayPrice = hoveredIso
    ? dayPriceByIso.get(hoveredIso)?.minNightAllInToman
    : draftStart
      ? dayPriceByIso.get(draftStart)?.minNightAllInToman
      : dayPriceByIso.get(checkIn)?.minNightAllInToman;

  return (
    <div className="space-y-3 tabular-fa">
      {/* Mode Switcher: Exact vs Flexible (HomeToGo pattern, Torob segmented rail) */}
      <div
        role="tablist"
        aria-label="حالت انتخاب تاریخ"
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'exact'}
          onClick={() => setMode('exact')}
          className={`cursor-pointer h-8 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
            mode === 'exact'
              ? 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] shadow-sm'
              : 'text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
          <span>تاریخ دقیق</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'flexible'}
          onClick={() => setMode('flexible')}
          className={`cursor-pointer h-8 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
            mode === 'flexible'
              ? 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] shadow-sm'
              : 'text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[var(--t-color-brand-red)]" aria-hidden="true" />
          <span>ارزان‌ترین تاریخ‌ها</span>
        </button>
      </div>

      {mode === 'exact' ? (
        <>
          {/* Quick Date Presets (NN/g Shortlist of Date Options) */}
          <div className="flex flex-wrap gap-1.5">
            {presets.slice(0, 4).map((p) => {
              const isActive = !draftStart && p.checkIn === checkIn && p.checkOut === checkOut;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setDraftStart(null);
                    onSelectRange({
                      checkIn: p.checkIn,
                      checkOut: p.checkOut,
                      nights: p.nights,
                      dayType: p.dayType,
                      isWeekend: p.dayType !== 'weekday',
                    });
                  }}
                  className={`cursor-pointer px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
                      : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-divider)] text-[var(--t-text-main)] hover:border-[var(--t-border-strong)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Status Header + All-In Nightly Floor Context (crucial on 375px mobile!) */}
          <div className="flex items-center justify-between gap-2 text-[11px] px-0.5">
            <span className="font-bold text-[var(--t-text-main)] truncate">
              {draftStart
                ? 'تاریخ خروج را انتخاب کنید'
                : `${formatJalaliRangeFa(checkIn, checkOut)} (${toFaDigits(currentNights)} شب)`}
            </span>
            {focusedDayPrice ? (
              <span className="text-[10px] font-semibold text-[var(--t-status-positive-text)] shrink-0">
                هر شب از {formatMapPrice(focusedDayPrice)} ({toFaDigits(params.guests)} نفر)
              </span>
            ) : (
              <span className="text-[10px] text-[var(--t-text-muted)] shrink-0">
                قیمت ۱ شب تمام‌شده ({toFaDigits(params.guests)} نفر)
              </span>
            )}
          </div>

          {/* Sat..Fri Jalali Price Calendar Grid (Fixed h-11/h-12 cell height => ZERO CLS!) */}
          <div className="rounded-xl border border-[var(--t-border-divider)] bg-[var(--t-bg-sunken)] p-2">
            <div className="grid grid-cols-7 gap-1 mb-1">
              {WEEKDAY_HEADERS.map((h, i) => (
                <div
                  key={h}
                  className={`text-center text-[10px] font-bold py-0.5 ${
                    i >= 5 ? 'text-[var(--t-color-brand-red)]' : 'text-[var(--t-text-muted)]'
                  }`}
                >
                  {h}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell) => {
                const isStart = cell.iso === activeStart;
                const isEnd = activeEnd !== null && cell.iso === activeEnd;
                const isInRange =
                  activeEnd !== null &&
                  diffDaysIso(activeStart, cell.iso) > 0 &&
                  diffDaysIso(cell.iso, activeEnd) > 0;
                const dayInfo = dayPriceByIso.get(cell.iso);
                const tier = matrix?.hasMeaningfulSpread ? (dayInfo?.tier ?? 'neutral') : 'neutral';
                const priceToman = dayInfo?.minNightAllInToman ?? null;

                let cellTone = 'hover:bg-[var(--t-bg-bright)] text-[var(--t-text-main)]';
                if (cell.isPast) {
                  cellTone = 'opacity-30 cursor-not-allowed text-[var(--t-text-muted)]';
                } else if (isStart || isEnd) {
                  cellTone = 'cursor-pointer bg-[var(--t-action-red-bg)] text-white font-extrabold';
                } else if (isInRange) {
                  cellTone =
                    'cursor-pointer bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] font-bold';
                } else if (tier === 'cheap') {
                  cellTone =
                    'cursor-pointer bg-[var(--t-status-positive-bg)]/70 hover:bg-[var(--t-status-positive-bg)] text-[var(--t-text-main)]';
                } else if (tier === 'peak') {
                  cellTone =
                    'cursor-pointer bg-[var(--t-status-caution-bg)]/70 hover:bg-[var(--t-status-caution-bg)] text-[var(--t-text-main)]';
                } else if (cell.isWeekend) {
                  cellTone =
                    'cursor-pointer hover:bg-[var(--t-bg-bright)] text-[var(--t-color-brand-red)]';
                }

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={cell.isPast}
                    onMouseEnter={() => !cell.isPast && setHoveredIso(cell.iso)}
                    onMouseLeave={() => setHoveredIso(null)}
                    onClick={() => handleCellClick(cell.iso, cell.isPeakHint)}
                    title={`${cell.dayLabel} ${cell.monthLabel}${
                      priceToman ? ` · شروع تمام‌شده از ${formatMapPrice(priceToman)}` : ''
                    }`}
                    className={`relative h-11 sm:h-12 rounded-lg text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors ${cellTone}`}
                  >
                    <span className="leading-none">{cell.dayLabel}</span>

                    {/* Fixed 12px sub-row prevents layout shift while lazy-fetching */}
                    <span className="h-3 flex items-center justify-center leading-none">
                      {cell.isPast ? null : isLoadingMatrix && !matrix ? (
                        <span className="w-5 h-1.5 rounded-full bg-[var(--t-border-default)]/70 animate-pulse" />
                      ) : priceToman ? (
                        <>
                          {/* Desktop: compact all-in price label */}
                          <span
                            className={`hidden sm:inline text-[9px] font-bold tracking-tight ${
                              isStart || isEnd
                                ? 'text-white/95'
                                : tier === 'cheap'
                                  ? 'text-[var(--t-status-positive-text)]'
                                  : tier === 'peak'
                                    ? 'text-[var(--t-status-caution-text)]'
                                    : 'text-[var(--t-text-muted)]'
                            }`}
                          >
                            {formatCompactCellPrice(priceToman)}
                          </span>
                          {/* Mobile (375px safe): clean semantic dot instead of cramped text */}
                          <span
                            className={`sm:hidden w-1.5 h-1.5 rounded-full ${
                              isStart || isEnd
                                ? 'bg-white'
                                : tier === 'cheap'
                                  ? 'bg-emerald-500'
                                  : tier === 'peak'
                                    ? 'bg-amber-500'
                                    : 'bg-[var(--t-border-strong)]/60'
                            }`}
                          />
                        </>
                      ) : cell.isFirstOfJalaliMonth && !isStart && !isEnd ? (
                        <span className="text-[8px] opacity-70 truncate max-w-full px-0.5">
                          {cell.monthLabel}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Minimal Legend (only shows color legend when spread >= 15%) */}
            <div className="mt-2 pt-1.5 border-t border-[var(--t-border-divider)] flex items-center justify-between gap-2 text-[10px] text-[var(--t-text-muted)]">
              {matrix?.hasMeaningfulSpread ? (
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    <span>ارزان‌تر</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
                    <span>پیک / گران‌تر</span>
                  </span>
                </div>
              ) : (
                <span>کف قیمت هر شب</span>
              )}
              <span>اعداد تقویم: قیمت ۱ شب ({toFaDigits(params.guests)} نفر، با کارمزد)</span>
            </div>
          </div>
        </>
      ) : (
        /* Flexible Dates Mode */
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--t-text-sec)]">مدت اقامت:</span>
            <div className="flex items-center gap-1">
              {FLEX_NIGHT_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setFlexNights(n)}
                  className={`cursor-pointer h-7 px-2.5 rounded-lg border text-[11px] font-bold transition-colors ${
                    flexNights === n
                      ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
                      : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-divider)] text-[var(--t-text-main)] hover:border-[var(--t-border-strong)]'
                  }`}
                >
                  {toFaDigits(n)} شب
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--t-text-sec)]">الگوی سفر:</span>
            <div className="flex items-center gap-1">
              {FLEX_PATTERNS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setFlexPattern(p.id)}
                  className={`cursor-pointer h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                    flexPattern === p.id
                      ? 'bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] border-[var(--t-color-brand-red)]/30'
                      : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-divider)] text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {isLoadingMatrix ? (
              [1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-[62px] rounded-xl bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)] animate-pulse"
                />
              ))
            ) : (matrix?.flexibleWindows ?? []).length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--t-bg-sunken)] text-center text-[11px] text-[var(--t-text-sec)]">
                بازه آزادی با این فیلترها در ۳۵ روز آینده پیدا نشد.
              </div>
            ) : (
              matrix?.flexibleWindows.map((win) => {
                const isSelected = win.checkIn === checkIn && win.checkOut === checkOut;
                return (
                  <button
                    key={`${win.checkIn}:${win.checkOut}`}
                    type="button"
                    onClick={() =>
                      onSelectRange(
                        {
                          checkIn: win.checkIn,
                          checkOut: win.checkOut,
                          nights: win.nights,
                          dayType: win.dayType,
                          isWeekend: win.dayType !== 'weekday',
                        },
                        true,
                      )
                    }
                    className={`cursor-pointer w-full p-2.5 rounded-xl border text-start flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-[var(--t-action-red-soft-bg)] border-[var(--t-color-brand-red)]/45'
                        : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-divider)] hover:border-[var(--t-border-strong)]'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold text-[var(--t-text-main)] truncate">
                        {win.jalaliRangeLabel}
                      </div>
                      <div className="text-[10px] text-[var(--t-text-sec)]">
                        {toFaDigits(win.availableVillasCount)} اقامتگاه آزاد · شبی از{' '}
                        {formatMapPrice(win.perNightAllInToman)}
                      </div>
                    </div>
                    <div className="text-end shrink-0 space-y-0.5">
                      <div className="text-xs font-extrabold text-[var(--t-text-main)]">
                        از {formatMillionLabel(win.minTotalToman)}
                      </div>
                      {win.savingVsWeekendPct >= 10 && (
                        <div className="text-[10px] font-bold text-[var(--t-status-positive-text)]">
                          {toFaDigits(win.savingVsWeekendPct)}٪ ارزان‌تر از آخرهفته
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
