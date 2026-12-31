'use client';

import { ArrowUpLeft, MapPin, Search, X } from 'lucide-react';
import type { FormEvent } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { toFaDigits } from '@/lib/format-fa';
import type { SubregionStat } from '@/lib/types';

interface SmartSearchBarProps {
  id: string;
  variant: 'hero' | 'header';
  value: string;
  isCompiling: boolean;
  subregionStats?: SubregionStat[];
  onChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
  onSelectSuggestion: (query: string) => void;
  onSelectRegion?: (region: string) => void;
}

const SMART_SUGGESTIONS: ReadonlyArray<{ label: string; hint: string; query: string }> = [
  {
    label: '۶ نفر آخر هفته سهیلیه، استخر آبگرم و بیلیارد',
    hint: 'دورهمی و تفریح',
    query: '۶ نفریم پنجشنبه و جمعه سهیلیه، استخر آبگرم و بیلیارد، زیر ۱۹ میلیون',
  },
  {
    label: 'کلبه سوئیسی دنج با جکوزی در کردان',
    hint: 'دنج و رمانتیک',
    query: 'کلبه سوئیسی دنج برای ۴ نفر با جکوزی و آتشدان در کردان',
  },
  {
    label: 'ویلای ۳ خوابه خانوادگی و بدون ریسک تهراندشت',
    hint: 'تاییدشده',
    query: '۶ نفر خانوادگی، ویلای ۳ خوابه بدون ریسک با استخر آبگرم در تهراندشت',
  },
  {
    label: 'ویلای اقتصادی زیر ۱۲ میلیون با استخر آبگرم',
    hint: 'به‌صرفه',
    query: '۴ نفر بدون ریسک با استخر آبگرم زیر ۱۲ میلیون',
  },
];

const REGIONS = ['کردان', 'سهیلیه', 'تهراندشت', 'چهارباغ', 'رامجین'] as const;

export function SmartSearchBar({
  id,
  variant,
  value,
  isCompiling,
  subregionStats = [],
  onChange,
  onSubmit,
  onSelectSuggestion,
  onSelectRegion,
}: SmartSearchBarProps) {
  const [focused, setFocused] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!focused) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocused(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [focused]);

  const statsMap = useMemo(
    () => new Map(subregionStats.map((s) => [s.subregion, s.count])),
    [subregionStats],
  );

  const filteredSuggestions = useMemo(() => {
    const q = value.trim();
    if (!q) return SMART_SUGGESTIONS;
    const matched = SMART_SUGGESTIONS.filter(
      (s) => s.label.includes(q) || s.query.includes(q) || s.hint.includes(q),
    );
    return matched.length > 0 ? matched : SMART_SUGGESTIONS.slice(0, 3);
  }, [value]);

  const isHero = variant === 'hero';

  const handleFormSubmit = (e: FormEvent) => {
    setFocused(false);
    onSubmit(e);
  };

  return (
    <div ref={rootRef} className={`relative w-full ${isHero ? 'max-w-3xl mx-auto' : 'max-w-2xl'}`}>
      <form onSubmit={handleFormSubmit}>
        <div
          style={{
            boxShadow: focused
              ? '0 0 0 4px rgba(215, 57, 72, 0.10), 0 12px 32px rgba(15, 23, 42, 0.10)'
              : isHero
                ? '0 8px 28px rgba(15, 23, 42, 0.07)'
                : '0 1px 2px rgba(15, 23, 42, 0.04)',
          }}
          className={`flex items-center rounded-full border transition-[border-color,box-shadow,background-color] duration-150 ${
            isHero ? 'h-14 sm:h-[60px] ps-5 pe-2 gap-3' : 'h-11 ps-4 pe-1.5 gap-2.5'
          } ${
            focused
              ? 'bg-[var(--t-bg-fog)] border-[var(--t-color-brand-red)]/60'
              : isHero
                ? 'bg-[var(--t-bg-fog)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
                : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-default)] hover:bg-[var(--t-bg-fog)] hover:border-[var(--t-border-strong)]'
          }`}
        >
          <Search
            className={`shrink-0 transition-colors ${isHero ? 'w-5 h-5' : 'w-4 h-4'} ${
              focused ? 'text-[var(--t-color-brand-red)]' : 'text-[var(--t-text-muted)]'
            }`}
            aria-hidden="true"
          />

          <input
            ref={inputRef}
            id={id}
            name="q"
            type="text"
            aria-label="جستجوی ویلا"
            autoComplete="off"
            value={value}
            onFocus={() => setFocused(true)}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              isHero
                ? 'مثلاً: ۶ نفر سهیلیه، استخر آبگرم تا ۱۵ میلیون'
                : 'جستجو: مثلاً ۶ نفر سهیلیه، استخر آبگرم و بیلیارد'
            }
            className={`tv-bare-input flex-1 min-w-0 bg-transparent text-[var(--t-text-main)] placeholder:text-[var(--t-text-muted)] ${
              isHero ? 'text-base sm:text-[15px]' : 'text-base sm:text-[13px]'
            }`}
          />

          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                inputRef.current?.focus();
              }}
              aria-label="پاک کردن جستجو"
              className="cursor-pointer w-7 h-7 rounded-full text-[var(--t-text-muted)] hover:text-[var(--t-text-main)] hover:bg-[var(--t-bg-bright)] flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="submit"
            disabled={isCompiling}
            className={`cursor-pointer rounded-full bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] active:scale-[0.96] text-white font-bold flex items-center justify-center gap-1.5 transition-[background-color,transform] duration-150 disabled:opacity-60 shrink-0 ${
              isHero ? 'h-10 sm:h-11 px-5 sm:px-6 text-sm' : 'h-8 px-4 text-xs'
            }`}
          >
            <span>{isCompiling ? 'تحلیل...' : 'جستجو'}</span>
          </button>
        </div>
      </form>

      {/* Modern Command-Style Suggestions Dropdown */}
      {focused && (
        <div
          style={{ boxShadow: 'var(--t-shadow-lg)' }}
          className="absolute top-full mt-2 inset-x-0 z-50 rounded-2xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] p-3 text-start space-y-3"
        >
          {/* Quick Regions Row */}
          {onSelectRegion && (
            <div className="space-y-1.5">
              <div className="px-1 text-[11px] font-bold text-[var(--t-text-muted)]">مناطق</div>
              <div className="flex flex-wrap gap-1.5">
                {REGIONS.map((region) => {
                  const count = statsMap.get(region);
                  return (
                    <button
                      key={region}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setFocused(false);
                        onSelectRegion(region);
                      }}
                      className="cursor-pointer h-8 px-3 rounded-full bg-[var(--t-bg-sunken)] hover:bg-[var(--t-bg-bright)] border border-[var(--t-border-divider)] text-xs font-semibold text-[var(--t-text-main)] flex items-center gap-1.5 tabular-fa transition-colors"
                    >
                      <MapPin
                        className="w-3 h-3 text-[var(--t-color-brand-red)]"
                        aria-hidden="true"
                      />
                      <span>{region}</span>
                      {count != null && (
                        <span className="text-[11px] text-[var(--t-text-muted)]">
                          {toFaDigits(count)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Smart Natural-Language Suggestions */}
          <div className="space-y-1 pt-2 border-t border-[var(--t-border-divider)]">
            <div className="px-1 pb-0.5 text-[11px] font-bold text-[var(--t-text-muted)]">
              پیشنهادهای جستجو
            </div>
            {filteredSuggestions.map((item) => (
              <button
                key={item.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setFocused(false);
                  onSelectSuggestion(item.query);
                }}
                className="cursor-pointer w-full px-2.5 py-2 rounded-xl hover:bg-[var(--t-bg-sunken)] flex items-center justify-between gap-3 text-xs transition-colors group"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Search
                    className="w-3.5 h-3.5 text-[var(--t-text-muted)] group-hover:text-[var(--t-color-brand-red)] shrink-0 transition-colors"
                    aria-hidden="true"
                  />
                  <span className="text-[var(--t-text-main)] font-medium truncate">
                    {item.label}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--t-text-muted)] shrink-0">
                  <span>{item.hint}</span>
                  <ArrowUpLeft className="w-3 h-3 opacity-60" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
