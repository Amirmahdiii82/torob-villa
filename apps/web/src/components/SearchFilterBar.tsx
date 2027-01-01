'use client';

import { CalendarDays, SlidersHorizontal, Users, X, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { JalaliDateRangePicker } from '@/components/JalaliDateRangePicker';
import { PopoverDropdown, type DropdownOption } from '@/components/PopoverDropdown';
import { DAY_TYPE_LABEL, formatMillionLabel, toFaDigits } from '@/lib/format-fa';
import {
  addDaysIso,
  buildQuickDatePresets,
  formatJalaliRangeFa,
  getDefaultUpcomingWeekend,
} from '@/lib/jalali-dates';
import type {
  CompiledIntentResponse,
  PropertyType,
  SortMode,
  SubregionStat,
  VillaSearchParams,
} from '@/lib/types';

interface SearchFilterBarProps {
  params: VillaSearchParams;
  subregionStats: SubregionStat[];
  compiledIntent: CompiledIntentResponse | null;
  advancedFiltersCount: number;
  onOpenMoreFilters: () => void;
  onUpdateParams: (patch: Partial<VillaSearchParams>) => void;
  onClearIntent: () => void;
}

const SORT_OPTIONS: ReadonlyArray<DropdownOption<SortMode>> = [
  {
    value: 'smart',
    label: 'پیشنهاد ترب',
    sublabel: 'تطابق با فیلترها و ارزش خرید',
  },
  {
    value: 'lowest_real',
    label: 'ارزان‌ترین قیمت واقعی',
    sublabel: 'با نفر اضافه، کودک و کارمزد',
  },
  {
    value: 'bait_trap',
    label: 'ارزان‌ترین قیمت پایه',
    sublabel: 'بر اساس نرخ پایه تبلیغاتی',
  },
];

const QUICK_AMENITIES: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'jacuzzi', label: 'جکوزی' },
  { key: 'billiards', label: 'بیلیارد' },
];

const BUDGET_PRESETS = [14_000_000, 20_000_000, 30_000_000] as const;

export function SearchFilterBar({
  params,
  subregionStats,
  compiledIntent,
  advancedFiltersCount,
  onOpenMoreFilters,
  onUpdateParams,
  onClearIntent,
}: SearchFilterBarProps) {
  const [stayOpen, setStayOpen] = useState(false);
  const stayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!stayOpen) return;
    const onDown = (e: MouseEvent) => {
      if (stayRef.current && !stayRef.current.contains(e.target as Node)) setStayOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStayOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [stayOpen]);

  const statsMap = new Map(subregionStats.map((s) => [s.subregion, s.count]));
  const totalCount = subregionStats.reduce((sum, s) => sum + s.count, 0);

  const childrenUnder5 = params.childrenUnder5 ?? 0;
  const adults = params.adults ?? Math.max(1, params.guests - childrenUnder5);
  const fallbackWknd = getDefaultUpcomingWeekend();
  const quickPresets = buildQuickDatePresets();
  const weekendPreset = quickPresets.find((p) => p.id === 'this_weekend');
  const midweekPreset = quickPresets.find((p) => p.id === 'midweek');
  const activeCheckIn = params.checkIn ?? fallbackWknd.checkIn;
  const activeCheckOut = params.checkOut ?? addDaysIso(activeCheckIn, params.nights);
  const dateRangeLabel = formatJalaliRangeFa(activeCheckIn, activeCheckOut);
  const activeDayType = params.dayType ?? (params.isWeekend ? 'weekend' : 'weekday');

  const regionOptions: Array<DropdownOption<string>> = [
    {
      value: '',
      label: 'همه محور کردان',
      sublabel: totalCount > 0 ? `${toFaDigits(totalCount)} اقامتگاه` : undefined,
    },
    ...(['کردان', 'سهیلیه', 'تهراندشت', 'چهارباغ', 'رامجین'] as const).map((r) => ({
      value: r,
      label: r,
      sublabel: statsMap.has(r) ? `${toFaDigits(statsMap.get(r) ?? 0)} اقامتگاه` : undefined,
    })),
  ];

  const handleTogglePropertyType = (type: PropertyType) => {
    onUpdateParams({ propertyType: params.propertyType === type ? undefined : type });
  };

  const activeAmenities = new Set(params.amenities ?? []);
  const handleToggleAmenity = (key: string) => {
    const next = new Set(activeAmenities);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onUpdateParams({ amenities: next.size > 0 ? Array.from(next) : undefined });
  };

  const handleGuestsChange = (nextAdults: number, nextChildren: number) => {
    const safeAdults = Math.min(20, Math.max(1, nextAdults));
    const safeChildren = Math.min(Math.max(0, 20 - safeAdults), Math.max(0, nextChildren));
    onUpdateParams({
      adults: safeAdults,
      childrenUnder5: safeChildren,
      guests: safeAdults + safeChildren,
    });
  };

  const handleNightsAdjust = (nextNights: number) => {
    const safeNights = Math.min(14, Math.max(1, nextNights));
    onUpdateParams({
      nights: safeNights,
      checkIn: activeCheckIn,
      checkOut: addDaysIso(activeCheckIn, safeNights),
    });
  };

  const handleRemoveChip = (chipKey: string) => {
    if (chipKey === 'subregion') onUpdateParams({ subregion: undefined, bbox: undefined });
    else if (chipKey === 'maxBudgetToman') onUpdateParams({ maxBudgetToman: undefined });
    else if (chipKey === 'propertyType') onUpdateParams({ propertyType: undefined });
    else if (chipKey === 'vibe') onUpdateParams({ vibe: undefined });
    else if (chipKey === 'onlyInstantBook') onUpdateParams({ onlyInstantBook: false });
    else if (chipKey === 'onlyVerifiedSafe') onUpdateParams({ onlyVerifiedSafe: false });
    else if (chipKey === 'minBedrooms') onUpdateParams({ minBedrooms: undefined });
    else if (chipKey === 'requireVerifiedWarmPool')
      onUpdateParams({ requireVerifiedWarmPool: false });
    else if (chipKey === 'requireAsphaltRoad') onUpdateParams({ requireAsphaltRoad: false });
    else if (chipKey === 'requireSignal4g') onUpdateParams({ requireSignal4g: false });
    else if (chipKey === 'requireNoStairs') onUpdateParams({ requireNoStairs: false });
    else if (chipKey.startsWith('amenity:')) {
      const target = chipKey.replace('amenity:', '');
      onUpdateParams({ amenities: (params.amenities ?? []).filter((a) => a !== target) });
    } else if (chipKey.startsWith('evidence:')) {
      const target = chipKey.replace('evidence:', '');
      const next = (params.evidenceTerms ?? []).filter((t) => t !== target);
      onUpdateParams({ evidenceTerms: next.length > 0 ? next : undefined });
    }
  };

  const hasManualActiveFilter = Boolean(
    params.subregion ||
    params.bbox ||
    params.maxBudgetToman ||
    params.propertyType ||
    params.minBedrooms ||
    params.requireVerifiedWarmPool ||
    params.requireAsphaltRoad ||
    params.requireSignal4g ||
    params.requireNoStairs ||
    params.onlyInstantBook ||
    params.onlyVerifiedSafe ||
    (params.amenities && params.amenities.length > 0) ||
    (params.evidenceTerms && params.evidenceTerms.length > 0) ||
    params.sortMode !== 'smart' ||
    (params.childrenUnder5 ?? 0) > 0 ||
    params.guests !== 4 ||
    params.nights !== 2,
  );

  return (
    <section
      aria-label="فیلترها و مرتب‌سازی"
      className="bg-[var(--t-bg-fog)] border-b border-[var(--t-border-divider)]"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <PopoverDropdown
              label="محدوده"
              value={params.subregion ?? ''}
              options={regionOptions}
              activeHighlight={Boolean(params.subregion)}
              onChange={(val) => onUpdateParams({ subregion: val || undefined, bbox: undefined })}
            />

            {/* Combined Stay, Adults/Children & Budget Popover */}
            <div ref={stayRef} className="relative">
              <button
                type="button"
                aria-expanded={stayOpen}
                onClick={() => setStayOpen((o) => !o)}
                className="cursor-pointer h-9 px-3 rounded-xl border border-[var(--t-border-default)] hover:border-[var(--t-border-strong)] bg-[var(--t-bg-fog)] text-xs font-semibold text-[var(--t-text-main)] flex items-center gap-2 tabular-fa transition-colors"
              >
                <Users className="w-3.5 h-3.5 text-[var(--t-text-sec)]" aria-hidden="true" />
                <span>
                  {childrenUnder5 > 0
                    ? `${toFaDigits(adults)} بزرگسال + ${toFaDigits(childrenUnder5)} کودک`
                    : `${toFaDigits(adults)} نفر`}
                </span>
                <span className="text-[var(--t-border-strong)]">·</span>
                <CalendarDays className="w-3.5 h-3.5 text-[var(--t-text-sec)]" aria-hidden="true" />
                <span>
                  {dateRangeLabel} ({toFaDigits(params.nights)} شب {DAY_TYPE_LABEL[activeDayType]})
                </span>
                {params.maxBudgetToman && (
                  <>
                    <span className="text-[var(--t-border-strong)]">·</span>
                    <span className="text-[var(--t-color-brand-red)]">
                      تا {formatMillionLabel(params.maxBudgetToman)}
                    </span>
                  </>
                )}
              </button>

              {stayOpen && (
                <div
                  style={{ boxShadow: 'var(--t-shadow-lg)' }}
                  className="fixed inset-x-3 bottom-3 sm:inset-auto sm:absolute sm:top-full sm:mt-2 sm:start-0 z-50 sm:w-[372px] max-h-[82vh] overflow-y-auto rounded-2xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] p-4 space-y-4 text-xs tabular-fa"
                >
                  <div className="sm:hidden flex items-center justify-between pb-1">
                    <span className="text-xs font-extrabold text-[var(--t-text-main)]">
                      تاریخ، نفرات و بودجه
                    </span>
                    <button
                      type="button"
                      onClick={() => setStayOpen(false)}
                      aria-label="بستن"
                      className="cursor-pointer w-8 h-8 rounded-xl bg-[var(--t-bg-sunken)] flex items-center justify-center"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[var(--t-text-sec)] font-medium block">
                      تاریخ ورود و خروج (تقویم شمسی)
                    </span>
                    <JalaliDateRangePicker
                      checkIn={activeCheckIn}
                      checkOut={activeCheckOut}
                      params={params}
                      onSelectRange={(next, shouldClose) => {
                        onUpdateParams(next);
                        if (shouldClose) setStayOpen(false);
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-[var(--t-text-main)] block">بزرگسال</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="کاهش تعداد بزرگسال"
                        onClick={() => handleGuestsChange(adults - 1, childrenUnder5)}
                        className="cursor-pointer w-8 h-8 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold"
                      >
                        −
                      </button>
                      <span className="w-7 text-center font-bold">{toFaDigits(adults)}</span>
                      <button
                        type="button"
                        aria-label="افزایش تعداد بزرگسال"
                        onClick={() => handleGuestsChange(adults + 1, childrenUnder5)}
                        className="cursor-pointer w-8 h-8 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-[var(--t-text-main)] block">
                        کودک (۳ تا ۵ سال)
                      </span>
                      <span className="text-[10px] text-[var(--t-status-positive-text)]">
                        در جاجیگا و شب رایگان
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="کاهش تعداد کودک"
                        onClick={() => handleGuestsChange(adults, childrenUnder5 - 1)}
                        className="cursor-pointer w-8 h-8 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold"
                      >
                        −
                      </button>
                      <span className="w-7 text-center font-bold">
                        {toFaDigits(childrenUnder5)}
                      </span>
                      <button
                        type="button"
                        aria-label="افزایش تعداد کودک"
                        onClick={() => handleGuestsChange(adults, childrenUnder5 + 1)}
                        className="cursor-pointer w-8 h-8 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-[var(--t-text-main)] block">
                        تعداد شب
                      </span>
                      <span className="text-[10px] text-[var(--t-text-sec)]">تا ۱۴ شب</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="کاهش تعداد شب"
                        onClick={() => handleNightsAdjust(params.nights - 1)}
                        className="cursor-pointer w-8 h-8 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold"
                      >
                        −
                      </button>
                      <span className="w-7 text-center font-bold">{toFaDigits(params.nights)}</span>
                      <button
                        type="button"
                        aria-label="افزایش تعداد شب"
                        onClick={() => handleNightsAdjust(params.nights + 1)}
                        className="cursor-pointer w-8 h-8 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-[var(--t-border-divider)]">
                    <span className="text-[var(--t-text-sec)] font-medium block">
                      سقف بودجه کل اقامت ({toFaDigits(params.nights)} شب · {toFaDigits(params.guests)} نفر)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {BUDGET_PRESETS.map((amount) => {
                        const active = params.maxBudgetToman === amount;
                        return (
                          <button
                            key={amount}
                            type="button"
                            onClick={() =>
                              onUpdateParams({ maxBudgetToman: active ? undefined : amount })
                            }
                            className={`cursor-pointer h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                              active
                                ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
                                : 'border-[var(--t-border-default)] text-[var(--t-text-main)] hover:bg-[var(--t-bg-bright)]'
                            }`}
                          >
                            تا {formatMillionLabel(amount)}
                          </button>
                        );
                      })}
                      {params.maxBudgetToman && (
                        <button
                          type="button"
                          onClick={() => onUpdateParams({ maxBudgetToman: undefined })}
                          className="cursor-pointer h-7 px-2.5 rounded-lg text-[11px] font-semibold text-[var(--t-color-brand-red)] hover:bg-[var(--t-action-red-soft-bg)]"
                        >
                          حذف سقف
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <span className="hidden md:inline-block h-5 w-px bg-[var(--t-border-divider)] mx-0.5" />

            {/* Quick Midweek vs Weekend 1-click Switch */}
            {midweekPreset && weekendPreset && (
              <div
                role="group"
                aria-label="نوع تاریخ"
                className="inline-flex items-center h-9 p-0.5 rounded-xl bg-[var(--t-bg-sunken)] border border-[var(--t-border-default)] text-xs font-semibold"
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdateParams({
                      checkIn: midweekPreset.checkIn,
                      checkOut: addDaysIso(midweekPreset.checkIn, params.nights),
                      nights: params.nights,
                      dayType: 'weekday',
                      isWeekend: false,
                    })
                  }
                  className={`cursor-pointer h-8 px-2.5 rounded-[10px] transition-colors ${
                    activeDayType === 'weekday'
                      ? 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] shadow-sm font-bold'
                      : 'text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]'
                  }`}
                >
                  وسط هفته
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateParams({
                      checkIn: weekendPreset.checkIn,
                      checkOut: addDaysIso(weekendPreset.checkIn, params.nights),
                      nights: params.nights,
                      dayType: 'weekend',
                      isWeekend: true,
                    })
                  }
                  className={`cursor-pointer h-8 px-2.5 rounded-[10px] transition-colors ${
                    activeDayType === 'weekend' || activeDayType === 'peak'
                      ? 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] shadow-sm font-bold'
                      : 'text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]'
                  }`}
                >
                  آخر هفته
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateParams({ requireVerifiedWarmPool: !params.requireVerifiedWarmPool })
              }
              className={`cursor-pointer h-9 px-3 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                params.requireVerifiedWarmPool
                  ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent font-semibold'
                  : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
              }`}
            >
              <span>استخر آبگرم</span>
              {params.requireVerifiedWarmPool && <X className="w-3 h-3" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={() => onUpdateParams({ onlyInstantBook: !params.onlyInstantBook })}
              className={`cursor-pointer h-9 px-3 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                params.onlyInstantBook
                  ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent font-semibold'
                  : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
              }`}
            >
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>رزرو فوری</span>
              {params.onlyInstantBook && <X className="w-3 h-3" aria-hidden="true" />}
            </button>

            {QUICK_AMENITIES.map((item) => {
              const active = activeAmenities.has(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleToggleAmenity(item.key)}
                  className={`cursor-pointer h-9 px-3 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent font-semibold'
                      : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <X className="w-3 h-3" aria-hidden="true" />}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => handleTogglePropertyType('cabin')}
              className={`cursor-pointer h-9 px-3 rounded-xl border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                params.propertyType === 'cabin'
                  ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent font-semibold'
                  : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
              }`}
            >
              <span>کلبه سوئیسی</span>
              {params.propertyType === 'cabin' && <X className="w-3 h-3" aria-hidden="true" />}
            </button>

            <button
              type="button"
              onClick={onOpenMoreFilters}
              className={`cursor-pointer h-9 px-3 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-1.5 tabular-fa ${
                advancedFiltersCount > 0
                  ? 'bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] border-[var(--t-color-brand-red)]/30'
                  : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>فیلترهای بیشتر</span>
              {advancedFiltersCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--t-color-brand-red)] text-white text-[10px] font-bold inline-flex items-center justify-center">
                  {toFaDigits(advancedFiltersCount)}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {hasManualActiveFilter && !compiledIntent && (
              <button
                type="button"
                onClick={onClearIntent}
                className="cursor-pointer h-9 px-3 rounded-xl border border-[var(--t-color-brand-red)]/30 bg-[var(--t-action-red-soft-bg)] text-[var(--t-color-brand-red)] hover:opacity-90 text-xs font-bold flex items-center gap-1 transition-opacity shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>پاک کردن فیلترها</span>
              </button>
            )}

            <PopoverDropdown
              label="مرتب‌سازی"
              value={params.sortMode}
              options={SORT_OPTIONS}
              align="end"
              onChange={(sortMode) => onUpdateParams({ sortMode })}
            />
          </div>
        </div>

        {/* Editable Intent Chips (only shown when natural-language search is active) */}
        {compiledIntent && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--t-border-divider)] text-xs">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] font-bold shrink-0">
                فیلترهای جستجو
              </span>

              {compiledIntent.detectedChips.map((chip) => {
                const removable = chip.key !== 'guests' && chip.key !== 'stay';
                return (
                  <span
                    key={chip.key}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--t-bg-bright)] text-[var(--t-text-main)] font-medium tabular-fa"
                  >
                    <span>{toFaDigits(chip.label.replace('.', '٫'))}</span>
                    {removable && (
                      <button
                        type="button"
                        onClick={() => handleRemoveChip(chip.key)}
                        aria-label={`حذف فیلتر ${chip.label}`}
                        className="cursor-pointer hover:text-[var(--t-color-brand-red)]"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClearIntent}
              className="cursor-pointer text-[11px] font-semibold text-[var(--t-text-sec)] hover:text-[var(--t-text-main)] flex items-center gap-1 shrink-0"
            >
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              <span>پاک کردن فیلترها</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
