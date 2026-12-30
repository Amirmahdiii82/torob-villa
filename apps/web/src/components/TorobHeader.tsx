'use client';

import { Code2, Moon, Sun } from 'lucide-react';

interface TorobHeaderProps {
  isNight: boolean;
  onToggleTheme: () => void;
  onOpenInspector: () => void;
}

export function TorobHeader({ isNight, onToggleTheme, onOpenInspector }: TorobHeaderProps) {
  return (
    <header className="bg-[var(--t-bg-fog)] border-b border-[var(--t-border-divider)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[var(--t-color-brand-red)] text-white flex items-center justify-center font-bold text-sm shrink-0">
            ت‌و
          </div>
          <div className="flex items-baseline gap-3 min-w-0">
            <span className="text-lg font-bold text-[var(--t-text-main)]">ترب‌ویلا</span>
            <span className="hidden md:inline text-xs text-[var(--t-text-sec)] border-s border-[var(--t-border-default)] ps-3">
              فراجستجوی قیمت تمام‌شده واقعی، آربیتراژ ۴ پلتفرم و هندسه مکانی کردان
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="cursor-pointer text-xs px-3 py-2 rounded-lg bg-[var(--t-commerce-perk-bg)] text-[var(--t-text-main)] border border-[var(--t-border-default)] hover:border-[var(--t-border-selected)] transition-colors flex items-center gap-1.5 font-medium"
          >
            {isNight ? (
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isNight ? 'تم روشن ترب' : 'تم تیره ترب'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenInspector}
            className="cursor-pointer text-xs px-3 py-2 rounded-lg bg-[var(--t-commerce-perk-bg)] text-[var(--t-text-main)] border border-[var(--t-border-default)] hover:border-[var(--t-border-selected)] transition-colors flex items-center gap-1.5 font-medium"
          >
            <Code2 className="w-3.5 h-3.5 text-[var(--t-text-brand)]" aria-hidden="true" />
            <span>پرونده مهندسی و GIS</span>
          </button>
        </div>
      </div>
    </header>
  );
}
