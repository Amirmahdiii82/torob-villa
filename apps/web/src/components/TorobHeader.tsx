'use client';

import { Moon, Scale, Sun } from 'lucide-react';
import type { FormEvent } from 'react';

import { SmartSearchBar } from '@/components/SmartSearchBar';
import { TorobBrandMark } from '@/components/TorobBrandMark';
import { toFaDigits } from '@/lib/format-fa';
import type { SubregionStat } from '@/lib/types';

interface TorobHeaderProps {
  isNight: boolean;
  showSearch: boolean;
  queryText: string;
  isCompiling: boolean;
  subregionStats: SubregionStat[];
  compareCount?: number;
  onOpenCompare?: () => void;
  onQueryTextChange: (value: string) => void;
  onCompileSubmit: (e: FormEvent) => void;
  onQuickPrompt: (query: string) => void;
  onSelectRegion: (region?: string) => void;
  onGoHome: () => void;
  onToggleTheme: () => void;
}

export function TorobHeader({
  isNight,
  showSearch,
  queryText,
  isCompiling,
  subregionStats,
  compareCount = 0,
  onOpenCompare,
  onQueryTextChange,
  onCompileSubmit,
  onQuickPrompt,
  onSelectRegion,
  onGoHome,
  onToggleTheme,
}: TorobHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[var(--t-bg-fog)]/95 backdrop-blur-md border-b border-[var(--t-border-divider)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="بازگشت به صفحه اصلی ترب‌ویلا"
          className="cursor-pointer shrink-0 flex items-center rounded-lg py-1 hover:opacity-90 transition-opacity"
        >
          <TorobBrandMark size="sm" />
        </button>

        {showSearch ? (
          <div className="flex-1 flex justify-center min-w-0">
            <SmartSearchBar
              id="header-intent-search"
              variant="header"
              value={queryText}
              isCompiling={isCompiling}
              subregionStats={subregionStats}
              onChange={onQueryTextChange}
              onSubmit={onCompileSubmit}
              onSelectSuggestion={onQuickPrompt}
              onSelectRegion={onSelectRegion}
            />
          </div>
        ) : (
          <div className="hidden sm:flex items-center text-xs font-medium text-[var(--t-text-sec)]">
            <span>کردان، سهیلیه، تهراندشت، چهارباغ و رامجین</span>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          {compareCount > 0 && onOpenCompare && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="cursor-pointer h-10 px-3 rounded-full border border-[var(--t-color-brand-red)]/35 bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] hover:opacity-90 text-xs font-bold inline-flex items-center gap-1.5 tabular-fa transition-opacity"
            >
              <Scale className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">مقایسه</span>
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--t-action-red-bg)] text-white text-[10px] font-extrabold inline-flex items-center justify-center">
                {toFaDigits(compareCount)}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isNight ? 'تغییر به حالت روشن' : 'تغییر به حالت تیره'}
            className="cursor-pointer w-10 h-10 rounded-full border border-[var(--t-border-default)] bg-[var(--t-bg-fog)] hover:bg-[var(--t-bg-bright)] text-[var(--t-text-main)] flex items-center justify-center transition-colors shrink-0"
          >
            {isNight ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
