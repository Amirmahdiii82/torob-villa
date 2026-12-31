'use client';

import { useMemo, useState } from 'react';

import { toFaDigits } from '@/lib/format-fa';
import {
  addDaysIso,
  buildQuickDatePresets,
  buildRollingJalaliGrid,
  diffDaysIso,
  formatJalaliRangeFa,
  getTodayTehranIso,
  isIranWeekendIso,
} from '@/lib/jalali-dates';
import type { StayDayType } from '@/lib/types';

interface JalaliDateRangePickerProps {
  checkIn: string;
  checkOut: string;
  onSelectRange: (next: {
    checkIn: string;
    checkOut: string;
    nights: number;
    dayType: StayDayType;
    isWeekend: boolean;
  }) => void;
}

const WEEKDAY_HEADERS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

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

export function JalaliDateRangePicker({
  checkIn,
  checkOut,
  onSelectRange,
}: JalaliDateRangePickerProps) {
  const todayIso = useMemo(() => getTodayTehranIso(), []);
  const presets = useMemo(() => buildQuickDatePresets(todayIso), [todayIso]);
  const cells = useMemo(() => buildRollingJalaliGrid(todayIso), [todayIso]);
  const [draftStart, setDraftStart] = useState<string | null>(null);

  const activeStart = draftStart ?? checkIn;
  const activeEnd = draftStart ? null : checkOut;

  const handleCellClick = (iso: string, isPeakHint: boolean) => {
    if (!draftStart) {
      setDraftStart(iso);
      return;
    }

    const diff = diffDaysIso(draftStart, iso);
    if (diff <= 0) {
      // Clicked on or before start date: reset start to the newly clicked date.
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

  return (
    <div className="space-y-3 tabular-fa">
      {/* Quick Presets */}
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => {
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
              className={`cursor-pointer px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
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

      {/* Status Header */}
      <div className="flex items-center justify-between text-[11px] px-0.5">
        <span className="font-bold text-[var(--t-text-main)]">
          {draftStart
            ? 'تاریخ خروج را انتخاب کنید'
            : `${formatJalaliRangeFa(checkIn, checkOut)} (${toFaDigits(currentNights)} شب)`}
        </span>
        <span className="text-[10px] text-[var(--t-text-muted)]">پنجشنبه/جمعه · پیک</span>
      </div>

      {/* Sat..Fri Jalali Calendar Grid */}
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

            return (
              <button
                key={cell.iso}
                type="button"
                disabled={cell.isPast}
                onClick={() => handleCellClick(cell.iso, cell.isPeakHint)}
                title={`${cell.dayLabel} ${cell.monthLabel}${cell.isPeakHint ? ' (ایام پیک)' : ''}`}
                className={`relative h-8 rounded-lg text-[11px] font-semibold flex flex-col items-center justify-center transition-colors ${
                  cell.isPast
                    ? 'opacity-30 cursor-not-allowed text-[var(--t-text-muted)]'
                    : isStart || isEnd
                      ? 'cursor-pointer bg-[var(--t-action-red-bg)] text-white font-extrabold'
                      : isInRange
                        ? 'cursor-pointer bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] font-bold'
                        : cell.isWeekend
                          ? 'cursor-pointer hover:bg-[var(--t-bg-bright)] text-[var(--t-color-brand-red)]'
                          : 'cursor-pointer hover:bg-[var(--t-bg-bright)] text-[var(--t-text-main)]'
                }`}
              >
                <span className="leading-none">{cell.dayLabel}</span>
                {cell.isFirstOfJalaliMonth && !isStart && !isEnd && (
                  <span className="text-[8px] leading-none opacity-75 mt-0.5 truncate max-w-full px-0.5">
                    {cell.monthLabel}
                  </span>
                )}
                {cell.isPeakHint && !isStart && !isEnd && (
                  <span
                    className="absolute top-1 end-1 w-1 h-1 rounded-full bg-amber-500"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
