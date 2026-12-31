'use client';

import { Scale, X } from 'lucide-react';

import { toFaDigits } from '@/lib/format-fa';
import type { RankedVilla } from '@/lib/types';

interface CompareFloatingBarProps {
  villas: readonly RankedVilla[];
  hiddenOnMobile?: boolean;
  onOpenModal: () => void;
  onRemove: (publicId: string) => void;
  onClear: () => void;
}

export function CompareFloatingBar({
  villas,
  hiddenOnMobile = false,
  onOpenModal,
  onRemove,
  onClear,
}: CompareFloatingBarProps) {
  if (villas.length === 0) return null;

  const canCompare = villas.length >= 2;

  return (
    <div
      className={`${
        hiddenOnMobile ? 'hidden sm:flex' : 'flex'
      } fixed bottom-20 lg:bottom-5 inset-x-3 sm:inset-x-auto sm:start-6 z-30 justify-center pointer-events-none`}
    >
      <div
        style={{ boxShadow: 'var(--t-shadow-lg)' }}
        className="pointer-events-auto h-14 px-3 rounded-2xl bg-[var(--t-bg-fog)]/95 backdrop-blur-md border border-[var(--t-border-default)] flex items-center gap-3 max-w-full tabular-fa"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {villas.map((v) => (
            <div key={v.publicId} className="relative group shrink-0">
              <img
                src={v.photos[0]}
                alt={v.canonicalTitle}
                title={v.canonicalTitle}
                className="w-10 h-10 rounded-xl object-cover border border-[var(--t-border-default)] bg-[var(--t-bg-bright)]"
              />
              <button
                type="button"
                onClick={() => onRemove(v.publicId)}
                aria-label={`حذف ${v.canonicalTitle} از مقایسه`}
                className="cursor-pointer absolute -top-1.5 -end-1.5 w-4 h-4 rounded-full bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] flex items-center justify-center"
              >
                <X className="w-2.5 h-2.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canCompare}
            onClick={onOpenModal}
            className={`cursor-pointer min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              canCompare
                ? 'bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] text-white'
                : 'bg-[var(--t-bg-sunken)] text-[var(--t-text-sec)]'
            }`}
          >
            <Scale className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {canCompare ? `مقایسه (${toFaDigits(villas.length)})` : '۱ ویلای دیگر انتخاب کنید'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClear}
            aria-label="پاک کردن لیست مقایسه"
            className="cursor-pointer w-8 h-8 rounded-xl text-[var(--t-text-muted)] hover:text-[var(--t-text-main)] hover:bg-[var(--t-bg-bright)] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
