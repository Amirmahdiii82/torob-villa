'use client';

import { Search, SlidersHorizontal } from 'lucide-react';
import type { FormEvent } from 'react';

import { formatShortMillion, toFaDigits } from '@/lib/format-fa';
import type { SortMode, VillaSearchParams } from '@/lib/types';

interface IntentSearchRibbonProps {
  queryText: string;
  onQueryTextChange: (value: string) => void;
  onCompileSubmit: (e: FormEvent) => void;
  isCompiling: boolean;
  params: VillaSearchParams;
  onUpdateParams: (patch: Partial<VillaSearchParams>) => void;
  onApplyPreset: (preset: 'party' | 'workation' | 'elderly') => void;
  activePreset: 'party' | 'workation' | 'elderly' | null;
}

const FILTER_TOGGLES: ReadonlyArray<{
  key: 'requireVerifiedWarmPool' | 'requireAsphaltRoad' | 'requireSignal4g' | 'requireNoStairs';
  label: string;
}> = [
  { key: 'requireVerifiedWarmPool', label: 'آبگرم تاییدشده' },
  { key: 'requireAsphaltRoad', label: 'مسیر آسفالت' },
  { key: 'requireSignal4g', label: 'اینترنت ۴G و دورکاری' },
  { key: 'requireNoStairs', label: 'همکف بدون پله' },
];

export function IntentSearchRibbon({
  queryText,
  onQueryTextChange,
  onCompileSubmit,
  isCompiling,
  params,
  onUpdateParams,
  onApplyPreset,
  activePreset,
}: IntentSearchRibbonProps) {
  return (
    <section
      aria-label="نوار جستجوی نیت‌محور"
      className="bg-[var(--t-bg-bright)] border-b border-[var(--t-border-divider)] py-3.5 px-4 sm:px-8"
    >
      <div className="max-w-[1440px] mx-auto space-y-3">
        <form
          onSubmit={onCompileSubmit}
          className="bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] rounded-xl grid grid-cols-1 md:grid-cols-12 items-stretch overflow-hidden"
        >
          <div className="md:col-span-2 px-3.5 py-2.5 border-b md:border-b-0 md:border-e border-[var(--t-border-divider)] flex flex-col justify-center">
            <label htmlFor="subregionSelect" className="text-[11px] text-[var(--t-text-sec)]">
              محدوده کریدور
            </label>
            <select
              id="subregionSelect"
              value={params.subregion ?? ''}
              onChange={(e) =>
                onUpdateParams({ subregion: e.target.value || undefined, bbox: undefined })
              }
              className="cursor-pointer bg-transparent text-sm font-semibold text-[var(--t-text-main)]"
            >
              <option value="">همه محور کردان</option>
              <option value="کردان">کردان</option>
              <option value="سهیلیه">سهیلیه</option>
              <option value="چهارباغ">چهارباغ</option>
              <option value="تهراندشت">تهراندشت</option>
              <option value="رامجین">رامجین</option>
            </select>
          </div>

          <div className="md:col-span-3 px-3.5 py-2 border-b md:border-b-0 md:border-e border-[var(--t-border-divider)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-[11px] text-[var(--t-text-sec)]">تقویم و مدت اقامت</span>
              <span className="block text-sm font-semibold text-[var(--t-text-main)] truncate">
                {params.isWeekend ? 'آخر هفته' : 'وسط هفته'} ({toFaDigits(params.nights)} شب)
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <select
                aria-label="تعداد شب اقامت"
                value={params.nights}
                onChange={(e) => onUpdateParams({ nights: Number(e.target.value) })}
                className="cursor-pointer text-xs px-1.5 py-1 rounded-md border border-[var(--t-border-default)] bg-[var(--t-bg-fog)] text-[var(--t-text-main)] tabular-fa"
              >
                <option value={1}>۱ شب</option>
                <option value={2}>۲ شب</option>
                <option value={3}>۳ شب</option>
              </select>
              <button
                type="button"
                onClick={() => onUpdateParams({ isWeekend: !params.isWeekend })}
                className="cursor-pointer text-xs px-2 py-1 rounded-md bg-[var(--t-commerce-perk-bg)] text-[var(--t-text-main)] font-medium"
              >
                {params.isWeekend ? 'وسط هفته' : 'آخر هفته'}
              </button>
            </div>
          </div>

          <div className="md:col-span-2 px-3.5 py-2 border-b md:border-b-0 md:border-e border-[var(--t-border-divider)] flex items-center justify-between gap-2 tabular-fa">
            <div>
              <span className="block text-[11px] text-[var(--t-text-sec)]">تعداد مهمان</span>
              <span className="block text-sm font-semibold text-[var(--t-text-main)]">
                {toFaDigits(params.guests)} نفر
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="کاهش تعداد مهمان"
                onClick={() => onUpdateParams({ guests: Math.max(1, params.guests - 1) })}
                className="cursor-pointer w-7 h-7 rounded-md border border-[var(--t-border-default)] bg-[var(--t-bg-fog)] text-sm font-semibold"
              >
                −
              </button>
              <button
                type="button"
                aria-label="افزایش تعداد مهمان"
                onClick={() => onUpdateParams({ guests: Math.min(20, params.guests + 1) })}
                className="cursor-pointer w-7 h-7 rounded-md border border-[var(--t-border-default)] bg-[var(--t-bg-fog)] text-sm font-semibold"
              >
                +
              </button>
            </div>
          </div>

          <div className="md:col-span-5 px-3 py-1.5 flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <label
                htmlFor="naturalIntentInput"
                className="flex items-center gap-1 text-[11px] text-[var(--t-assistant-text)] font-medium"
              >
                <SlidersHorizontal
                  className="w-3 h-3 text-[var(--t-assistant-bg)]"
                  aria-hidden="true"
                />
                <span>دستیار درک نیت (تبدیل جمله فارسی به فیلترهای قطعی)</span>
              </label>
              <input
                id="naturalIntentInput"
                type="text"
                value={queryText}
                onChange={(e) => onQueryTextChange(e.target.value)}
                placeholder="مثلاً: ۶ نفریم پنجشنبه سهیلیه، استخر واقعاً گرم و زیر ۱۹ میلیون..."
                className="w-full bg-transparent text-sm text-[var(--t-text-main)] py-0.5"
              />
            </div>

            <button
              type="submit"
              disabled={isCompiling}
              style={{ background: 'var(--t-action-red-bg-gradient)' }}
              className="cursor-pointer shrink-0 h-10 px-4 rounded-lg text-white font-semibold text-xs flex items-center gap-1.5 disabled:opacity-60"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isCompiling ? 'تحلیل...' : 'جستجو'}</span>
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TOGGLES.map((f) => {
              const active = params[f.key];
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => onUpdateParams({ [f.key]: !active })}
                  className={`cursor-pointer h-8 px-3 rounded-full border text-xs transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'bg-[var(--t-action-blue-bg)] text-white border-[var(--t-action-blue-bg)] font-semibold'
                      : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-selected)]'
                  }`}
                >
                  <span>{f.label}</span>
                  {active && <span aria-hidden="true">×</span>}
                </button>
              );
            })}

            {params.maxBudgetToman && (
              <button
                type="button"
                onClick={() => onUpdateParams({ maxBudgetToman: undefined })}
                className="cursor-pointer h-8 px-3 rounded-full border bg-[var(--t-action-blue-soft-bg)] text-[var(--t-text-link)] border-[var(--t-border-selected)] text-xs font-semibold flex items-center gap-1.5 tabular-fa"
              >
                <span>بودجه تا {formatShortMillion(params.maxBudgetToman)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}

            <span className="hidden sm:inline text-[var(--t-border-default)] px-1">|</span>
            <span className="text-xs text-[var(--t-text-sec)]">سناریوی آماده:</span>
            {(
              [
                ['party', 'دورهمی ۶ نفره'],
                ['workation', 'دورکاری ۴G'],
                ['elderly', 'خانوادگی بدون پله'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onApplyPreset(key)}
                className={`cursor-pointer text-xs px-1.5 py-0.5 ${
                  activePreset === key
                    ? 'underline underline-offset-4 font-semibold text-[var(--t-text-link)]'
                    : 'text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="sortModeSelect" className="text-[var(--t-text-sec)]">
              مرتب‌سازی:
            </label>
            <select
              id="sortModeSelect"
              value={params.sortMode}
              onChange={(e) => onUpdateParams({ sortMode: e.target.value as SortMode })}
              className="cursor-pointer bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--t-text-main)]"
            >
              <option value="smart">تطابق نیت و ارزش واقعی</option>
              <option value="lowest_real">کمترین قیمت تمام‌شده واقعی</option>
              <option value="bait_trap">ارزان‌ترین قیمت پایه (شبیه‌ساز تله)</option>
            </select>
          </div>
        </div>
      </div>
    </section>
  );
}
