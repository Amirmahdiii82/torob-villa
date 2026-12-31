'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  sublabel?: string;
}

interface PopoverDropdownProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<DropdownOption<T>>;
  onChange: (value: T) => void;
  align?: 'start' | 'end';
  activeHighlight?: boolean;
}

export function PopoverDropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  align = 'start',
  activeHighlight = false,
}: PopoverDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`cursor-pointer h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${
          activeHighlight
            ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
            : 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-[var(--t-border-default)] hover:border-[var(--t-border-strong)]'
        }`}
      >
        <span className="text-[var(--t-text-muted)] font-normal">{label}:</span>
        <span>{selected?.label ?? ''}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          style={{ boxShadow: 'var(--t-shadow-lg)' }}
          className={`absolute top-full mt-2 z-40 min-w-[220px] rounded-2xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] p-1.5 ${
            align === 'end' ? 'end-0' : 'start-0'
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`cursor-pointer w-full px-3 py-2 rounded-xl text-start flex items-center justify-between gap-3 text-xs transition-colors ${
                  isSelected
                    ? 'bg-[var(--t-bg-bright)] text-[var(--t-text-main)] font-bold'
                    : 'text-[var(--t-text-main)] hover:bg-[var(--t-bg-hover)] font-medium'
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate">{opt.label}</span>
                  {opt.sublabel && (
                    <span className="block text-[11px] font-normal text-[var(--t-text-sec)] mt-0.5">
                      {opt.sublabel}
                    </span>
                  )}
                </span>
                {isSelected && (
                  <Check
                    className="w-3.5 h-3.5 text-[var(--t-color-brand-red)] shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
