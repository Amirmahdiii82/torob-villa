'use client';

import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { toFaDigits } from '@/lib/format-fa';
import type { PropertyType, VillaSearchParams } from '@/lib/types';

interface MoreFiltersModalProps {
  open: boolean;
  params: VillaSearchParams;
  matchedCount: number;
  onUpdateParams: (patch: Partial<VillaSearchParams>) => void;
  onResetAdvanced: () => void;
  onClose: () => void;
}

const PROPERTY_TYPES: ReadonlyArray<{ value: PropertyType | ''; label: string }> = [
  { value: '', label: 'همه انواع' },
  { value: 'villa', label: 'ویلا' },
  { value: 'garden_villa', label: 'باغ‌ویلا' },
  { value: 'duplex', label: 'دوبلکس' },
  { value: 'cabin', label: 'کلبه سوئیسی' },
];

const BEDROOM_OPTIONS: ReadonlyArray<{ value: number | undefined; label: string }> = [
  { value: undefined, label: 'همه' },
  { value: 2, label: '۲ خواب+' },
  { value: 3, label: '۳ خواب+' },
  { value: 4, label: '۴ خواب+' },
];

const AMENITY_OPTIONS: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'jacuzzi', label: 'جکوزی' },
  { key: 'billiards', label: 'بیلیارد' },
  { key: 'foosball', label: 'فوتبالدستی' },
  { key: 'firepit', label: 'آتشدان' },
  { key: 'sound_system', label: 'سیستم صوتی' },
  { key: 'pet_friendly', label: 'حیوان خانگی مجاز' },
];

const SPECIAL_GUARDS: ReadonlyArray<{
  key: 'onlyVerifiedSafe' | 'requireAsphaltRoad' | 'requireSignal4g' | 'requireNoStairs';
  label: string;
  desc: string;
}> = [
  {
    key: 'onlyVerifiedSafe',
    label: 'بدون ریسک اختلاف تقویم',
    desc: 'حذف اقامتگاه‌هایی که تقویم آن‌ها بین سایت‌ها هماهنگ نیست',
  },
  {
    key: 'requireAsphaltRoad',
    label: 'مسیر آسفالت تا پارکینگ',
    desc: 'بدون کوچه خاکی در مسیر دسترسی',
  },
  {
    key: 'requireSignal4g',
    label: 'آنتن ۴G و اینترنت پایدار',
    desc: 'مناسب دورکاری و جلسه آنلاین با تایید مهمانان قبلی',
  },
  {
    key: 'requireNoStairs',
    label: 'همکف بدون پله',
    desc: 'مناسب خانواده و سالمندان',
  },
];

export function MoreFiltersModal({
  open,
  params,
  matchedCount,
  onUpdateParams,
  onResetAdvanced,
  onClose,
}: MoreFiltersModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  const activeAmenities = new Set(params.amenities ?? []);

  const toggleAmenity = (key: string) => {
    const next = new Set(activeAmenities);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onUpdateParams({ amenities: next.size > 0 ? Array.from(next) : undefined });
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-label="فیلترهای پیشرفته اقامتگاه"
      className="m-0 mt-auto sm:m-auto w-full sm:w-[calc(100%-2rem)] max-w-xl max-h-[88vh] sm:max-h-[85vh] rounded-t-3xl sm:rounded-2xl bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border border-[var(--t-border-default)] p-0 backdrop:bg-black/45 overflow-hidden"
    >
      <div className="flex flex-col max-h-[88vh] sm:max-h-[85vh]">
        {/* Mobile Bottom Sheet Grab Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5">
          <span
            className="w-10 h-1 rounded-full bg-[var(--t-border-strong)]/70"
            aria-hidden="true"
          />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--t-border-divider)] flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold m-0">فیلترهای بیشتر</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="cursor-pointer w-8 h-8 rounded-xl border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Sections */}
        <div className="p-5 overflow-y-auto space-y-6">
          {/* 1. Property Type */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold text-[var(--t-text-sec)] m-0">نوع اقامتگاه</h3>
            <div className="flex flex-wrap gap-2">
              {PROPERTY_TYPES.map((opt) => {
                const active = (params.propertyType ?? '') === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() =>
                      onUpdateParams({
                        propertyType: (opt.value || undefined) as PropertyType | undefined,
                      })
                    }
                    className={`cursor-pointer h-9 px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
                        : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Bedrooms */}
          <section className="space-y-2.5 pt-4 border-t border-[var(--t-border-divider)]">
            <h3 className="text-xs font-bold text-[var(--t-text-sec)] m-0">
              حداقل تعداد اتاق خواب
            </h3>
            <div className="grid grid-cols-4 gap-2 tabular-fa">
              {BEDROOM_OPTIONS.map((opt) => {
                const active = params.minBedrooms === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onUpdateParams({ minBedrooms: opt.value })}
                    className={`cursor-pointer h-9 rounded-xl border text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
                        : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Leisure & Amenities */}
          <section className="space-y-2.5 pt-4 border-t border-[var(--t-border-divider)]">
            <h3 className="text-xs font-bold text-[var(--t-text-sec)] m-0">
              امکانات تفریحی و رفاهی
            </h3>
            <div className="flex flex-wrap gap-2">
              {AMENITY_OPTIONS.map((item) => {
                const active = activeAmenities.has(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleAmenity(item.key)}
                    className={`cursor-pointer h-9 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
                        : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Booking & Access Conditions */}
          <section className="space-y-2.5 pt-4 border-t border-[var(--t-border-divider)]">
            <h3 className="text-xs font-bold text-[var(--t-text-sec)] m-0">شرایط رزرو و دسترسی</h3>
            <div className="space-y-2">
              {SPECIAL_GUARDS.map((guard) => {
                const active = params[guard.key];
                return (
                  <button
                    key={guard.key}
                    type="button"
                    onClick={() => onUpdateParams({ [guard.key]: !active })}
                    className={`cursor-pointer w-full p-3 rounded-xl border text-start flex items-center justify-between gap-3 transition-colors ${
                      active
                        ? 'bg-[var(--t-bg-bright)] border-[var(--t-ink-active-bg)]'
                        : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-divider)] hover:border-[var(--t-border-strong)]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-[var(--t-text-main)]">
                        {guard.label}
                      </div>
                      <div className="text-[11px] text-[var(--t-text-sec)] mt-0.5">
                        {guard.desc}
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-[var(--t-action-red-bg)] border-transparent text-white'
                          : 'bg-[var(--t-bg-fog)] border-[var(--t-border-strong)]'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Sticky Footer (44px+ Thumb Zone on mobile) */}
        <div className="px-5 py-3.5 border-t border-[var(--t-border-divider)] bg-[var(--t-bg-sunken)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetAdvanced}
            className="cursor-pointer min-h-[44px] px-2 text-xs font-semibold text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]"
          >
            پاک کردن فیلترها
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer min-h-[44px] px-5 rounded-xl bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] active:scale-[0.97] text-white text-xs font-bold transition-[background-color,transform] duration-150 tabular-fa"
          >
            نمایش {toFaDigits(matchedCount)} اقامتگاه
          </button>
        </div>
      </div>
    </dialog>
  );
}
