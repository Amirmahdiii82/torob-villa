'use client';

import { Moon, Sun } from 'lucide-react';
import type { FormEvent } from 'react';

import { SmartSearchBar } from '@/components/SmartSearchBar';
import { TorobBrandMark } from '@/components/TorobBrandMark';
import type { SubregionStat } from '@/lib/types';

interface TorobHeaderProps {
  isNight: boolean;
  showSearch: boolean;
  queryText: string;
  isCompiling: boolean;
  subregionStats: SubregionStat[];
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
    </header>
  );
}
