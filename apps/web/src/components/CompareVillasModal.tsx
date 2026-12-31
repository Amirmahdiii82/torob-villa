'use client';

import { Check, ExternalLink, Scale, Share2, Star, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { buildClickoutUrl } from '@/lib/api-client';
import {
  formatComplaintWindow,
  formatMapPrice,
  formatMillionLabel,
  formatToman,
  PLATFORM_LABEL,
  toFaDigits,
} from '@/lib/format-fa';
import type { RankedVilla } from '@/lib/types';

interface CompareVillasModalProps {
  open: boolean;
  villas: readonly RankedVilla[];
  nights: number;
  guests: number;
  jalaliRangeLabel?: string;
  loading?: boolean;
  onRemove: (publicId: string) => void;
  onOpenDossier: (villa: RankedVilla) => void;
  onClose: () => void;
}

interface CompareRow {
  key: string;
  label: string;
  values: string[];
  winnerIndices: number[];
  isDifferent: boolean;
}

function formatPoolShort(villa: RankedVilla): string {
  const st = villa.claims.pool_temp?.status;
  if (st === 'verified') return 'تاییدشده';
  if (st === 'contradicted' || st === 'conflict') return 'نیازمند استعلام';
  return 'ثبت‌نشده';
}

function formatRiskShort(villa: RankedVilla): string {
  const lvl = villa.doubleBookingRiskLevel ?? (villa.doubleBookingRisk ? 'high' : 'none');
  if (lvl === 'high') return 'ریسک بالا';
  if (lvl === 'watch') return 'استعلام تقویم';
  return 'ایمن';
}

export function CompareVillasModal({
  open,
  villas,
  nights,
  guests,
  jalaliRangeLabel,
  loading = false,
  onRemove,
  onOpenDossier,
  onClose,
}: CompareVillasModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [diffOnly, setDiffOnly] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  // Mobile (375px) shows strictly 2 columns at a time when 3 villas are selected (NN/g rule)
  const [mobilePairIndex, setMobilePairIndex] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  const rows: CompareRow[] = useMemo(() => {
    if (villas.length === 0) return [];

    const totals = villas.map((v) => v.winningOffer.pricing.realTotalToman);
    const minTotal = Math.min(...totals);
    const ratings = villas.map((v) => v.bayesianRating);
    const maxRating = Math.max(...ratings);
    const complaintHours = villas.map((v) => v.winningOffer.complaintWindowHours);
    const maxComplaint = Math.max(...complaintHours);

    const makeRow = (
      key: string,
      label: string,
      values: string[],
      winnerIndices: number[] = [],
    ): CompareRow => ({
      key,
      label,
      values,
      winnerIndices: new Set(values).size > 1 ? winnerIndices : [],
      isDifferent: new Set(values).size > 1,
    });

    return [
      makeRow(
        'realTotal',
        'قیمت کل واقعی',
        villas.map((v) => `${formatToman(v.winningOffer.pricing.realTotalToman)} ت`),
        totals.map((t, i) => (t === minTotal ? i : -1)).filter((i) => i >= 0),
      ),
      makeRow(
        'perPerson',
        'سهم هر نفر',
        villas.map((v) => formatMapPrice(v.winningOffer.pricing.perPersonToman)),
        totals.map((t, i) => (t === minTotal ? i : -1)).filter((i) => i >= 0),
      ),
      makeRow(
        'platform',
        'ارزان‌ترین سایت',
        villas.map(
          (v) =>
            `${PLATFORM_LABEL[v.winningOffer.platform]} (${toFaDigits(v.winningOffer.guestFeePct)}٪)`,
        ),
      ),
      makeRow(
        'saving',
        'صرفه‌جویی بین سایت‌ها',
        villas.map((v) =>
          v.arbitrageSavingToman >= 250_000
            ? `${formatMillionLabel(v.arbitrageSavingToman)} (${toFaDigits(v.arbitrageSavingPct)}٪)`
            : 'اختلاف ناچیز',
        ),
      ),
      makeRow(
        'rating',
        'امتیاز واقعی (بیزی)',
        villas.map(
          (v) =>
            `${toFaDigits(v.bayesianRating.toFixed(1).replace('.', '٫'))} (${toFaDigits(v.mergedReviewsCount)} نظر)`,
        ),
        ratings.map((r, i) => (r === maxRating ? i : -1)).filter((i) => i >= 0),
      ),
      makeRow(
        'specs',
        'خواب · بنا · پایه',
        villas.map(
          (v) =>
            `${toFaDigits(v.bedrooms)} خواب · ${toFaDigits(v.buildingAreaSqm)}م² · ${toFaDigits(v.winningOffer.baseCapacity)} نفر`,
        ),
      ),
      makeRow(
        'pool',
        'استخر آبگرم',
        villas.map(formatPoolShort),
        villas
          .map((v, i) => (v.claims.pool_temp?.status === 'verified' ? i : -1))
          .filter((i) => i >= 0),
      ),
      makeRow(
        'road',
        'مسیر دسترسی OSM',
        villas.map((v) => (v.intersectsUnpavedOsmWay ? 'بخشی خاکی' : 'آسفالت کامل')),
        villas.map((v, i) => (!v.intersectsUnpavedOsmWay ? i : -1)).filter((i) => i >= 0),
      ),
      makeRow(
        'complaint',
        'مهلت شکایت',
        villas.map((v) => formatComplaintWindow(v.winningOffer.complaintWindowHours)),
        complaintHours.map((h, i) => (h === maxComplaint ? i : -1)).filter((i) => i >= 0),
      ),
      makeRow(
        'risk',
        'وضعیت تقویم',
        villas.map(formatRiskShort),
        villas
          .map((v, i) => ((v.doubleBookingRiskLevel ?? 'none') === 'none' ? i : -1))
          .filter((i) => i >= 0),
      ),
    ];
  }, [villas]);

  const visibleRows = diffOnly ? rows.filter((r) => r.isDifferent) : rows;

  const mobilePairIndices: [number, number] =
    villas.length === 3
      ? mobilePairIndex === 0
        ? [0, 1]
        : mobilePairIndex === 1
          ? [0, 2]
          : [1, 2]
      : [0, Math.min(1, Math.max(0, villas.length - 1))];

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard blocked in non-secure context.
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-label="مقایسه کنار هم اقامتگاه‌ها"
      className="m-0 mt-auto sm:m-auto w-full sm:w-[calc(100%-2rem)] max-w-4xl max-h-[92vh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-2xl bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border border-[var(--t-border-default)] p-0 backdrop:bg-black/50 overflow-hidden"
    >
      <div className="flex flex-col max-h-[92vh] sm:max-h-[88vh] tabular-fa">
        {/* Mobile Grab Handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5">
          <span
            className="w-10 h-1 rounded-full bg-[var(--t-border-strong)]/70"
            aria-hidden="true"
          />
        </div>

        {/* Top Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[var(--t-border-divider)] flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <h2 className="text-sm sm:text-base font-extrabold m-0 flex items-center gap-2">
              <Scale className="w-4 h-4 text-[var(--t-color-brand-red)]" aria-hidden="true" />
              <span>مقایسه {toFaDigits(villas.length)} اقامتگاه</span>
            </h2>
            <p className="text-[11px] text-[var(--t-text-sec)] m-0">
              {jalaliRangeLabel ? `${jalaliRangeLabel} · ` : ''}
              {toFaDigits(nights)} شب · {toFaDigits(guests)} نفر (قیمت تمام‌شده واقعی)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDiffOnly((d) => !d)}
              aria-pressed={diffOnly}
              className={`cursor-pointer h-9 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                diffOnly
                  ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)] border-transparent'
                  : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-default)] text-[var(--t-text-main)] hover:border-[var(--t-border-strong)]'
              }`}
            >
              فقط تفاوت‌ها
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="cursor-pointer h-9 px-3 rounded-xl border border-[var(--t-border-default)] bg-[var(--t-bg-fog)] hover:bg-[var(--t-bg-bright)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              {copiedLink ? (
                <>
                  <Check
                    className="w-3.5 h-3.5 text-[var(--t-status-positive-text)]"
                    aria-hidden="true"
                  />
                  <span>لینک کپی شد</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">لینک مقایسه برای گروه</span>
                  <span className="sm:hidden">لینک</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن مقایسه"
              className="cursor-pointer w-9 h-9 rounded-xl border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] flex items-center justify-center"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mobile 3-Villa Pair Switcher (keeps mobile strictly 2 columns side-by-side) */}
        {villas.length === 3 && (
          <div className="sm:hidden px-4 py-2 border-b border-[var(--t-border-divider)] bg-[var(--t-bg-sunken)] flex items-center gap-1.5 text-[11px]">
            {(
              [
                [0, 'اول و دوم'],
                [1, 'اول و سوم'],
                [2, 'دوم و سوم'],
              ] as const
            ).map(([idx, lbl]) => (
              <button
                key={idx}
                type="button"
                onClick={() => setMobilePairIndex(idx)}
                className={`cursor-pointer flex-1 h-8 rounded-lg font-bold transition-colors ${
                  mobilePairIndex === idx
                    ? 'bg-[var(--t-ink-active-bg)] text-[var(--t-ink-active-fg)]'
                    : 'bg-[var(--t-bg-fog)] text-[var(--t-text-sec)] border border-[var(--t-border-divider)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        {/* Scrollable Comparison Content */}
        <div className="flex-1 overflow-y-auto">
          {loading && villas.length < 2 ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-12 rounded-xl bg-[var(--t-bg-sunken)] animate-pulse" />
              ))}
            </div>
          ) : villas.length < 2 ? (
            <div className="p-8 text-center text-xs text-[var(--t-text-sec)]">
              برای مقایسه کنار هم، حداقل ۲ اقامتگاه انتخاب کنید.
            </div>
          ) : (
            <>
              {/* Desktop 2-3 Column Table with Sticky Villa Header (NN/g compliant) */}
              <div className="hidden sm:block">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-[var(--t-bg-fog)]/95 backdrop-blur-md border-b border-[var(--t-border-default)]">
                    <tr>
                      <th className="w-40 p-3.5 text-start align-bottom text-[11px] font-bold text-[var(--t-text-muted)]">
                        معیار مقایسه
                      </th>
                      {villas.map((v) => (
                        <th
                          key={v.publicId}
                          className="p-3.5 text-start align-top border-s border-[var(--t-border-divider)]"
                        >
                          <div className="flex items-start gap-2.5">
                            <img
                              src={v.photos[0]}
                              alt={v.canonicalTitle}
                              className="w-16 h-12 rounded-xl object-cover shrink-0 bg-[var(--t-bg-bright)]"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-start justify-between gap-1">
                                <button
                                  type="button"
                                  onClick={() => onOpenDossier(v)}
                                  className="cursor-pointer text-start font-extrabold text-[var(--t-text-main)] hover:text-[var(--t-color-brand-red)] line-clamp-1"
                                >
                                  {v.canonicalTitle}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRemove(v.publicId)}
                                  aria-label={`حذف ${v.canonicalTitle}`}
                                  className="cursor-pointer p-0.5 rounded text-[var(--t-text-muted)] hover:text-[var(--t-text-main)] shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                              <div className="text-[11px] font-normal text-[var(--t-text-sec)] flex items-center gap-1.5">
                                <span className="truncate">{v.subregion}</span>
                                <span>·</span>
                                <span className="inline-flex items-center gap-0.5 text-[var(--t-commerce-rating-fg)] font-bold">
                                  <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                                  {toFaDigits(v.bayesianRating.toFixed(1).replace('.', '٫'))}
                                </span>
                              </div>
                            </div>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row, rIdx) => (
                      <tr
                        key={row.key}
                        className={
                          rIdx % 2 === 1 ? 'bg-[var(--t-bg-sunken)]/55' : 'bg-[var(--t-bg-fog)]'
                        }
                      >
                        <td className="p-3 font-bold text-[var(--t-text-sec)] border-b border-[var(--t-border-divider)]">
                          {row.label}
                        </td>
                        {row.values.map((val, cIdx) => {
                          const isWinner = row.winnerIndices.includes(cIdx);
                          return (
                            <td
                              key={`${row.key}:${villas[cIdx]?.publicId}`}
                              className={`p-3 border-s border-b border-[var(--t-border-divider)] ${
                                isWinner
                                  ? 'bg-[var(--t-status-positive-bg)]/55 text-[var(--t-status-positive-text)] font-extrabold'
                                  : 'text-[var(--t-text-main)] font-semibold'
                              }`}
                            >
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    {/* Action Row */}
                    <tr className="bg-[var(--t-bg-sunken)]/40">
                      <td className="p-3.5 font-bold text-[var(--t-text-sec)]">انتخاب نهایی</td>
                      {villas.map((v) => (
                        <td
                          key={`cta:${v.publicId}`}
                          className="p-3.5 border-s border-[var(--t-border-divider)]"
                        >
                          <div className="flex items-center gap-2">
                            <a
                              href={buildClickoutUrl(v.winningOffer.clickoutPath)}
                              target="_blank"
                              rel="noreferrer"
                              className="flex-1 h-9 px-3 rounded-xl bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                            >
                              <span>رزرو در {PLATFORM_LABEL[v.winningOffer.platform]}</span>
                              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                            <button
                              type="button"
                              onClick={() => onOpenDossier(v)}
                              className="cursor-pointer h-9 px-2.5 rounded-xl border border-[var(--t-border-default)] bg-[var(--t-bg-fog)] hover:bg-[var(--t-bg-bright)] text-[11px] font-bold"
                            >
                              جزئیات
                            </button>
                          </div>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Mobile 2-Column Clean View (zero cramped horizontal overflow at 375px!) */}
              <div className="sm:hidden">
                <div className="sticky top-0 z-10 grid grid-cols-2 gap-2 p-3 bg-[var(--t-bg-fog)]/95 backdrop-blur-md border-b border-[var(--t-border-default)]">
                  {mobilePairIndices.map((idx) => {
                    const v = villas[idx];
                    if (!v) return null;
                    return (
                      <div
                        key={v.publicId}
                        className="p-2 rounded-xl bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)] space-y-1.5"
                      >
                        <div className="relative h-20 rounded-lg overflow-hidden bg-[var(--t-bg-bright)]">
                          <img
                            src={v.photos[0]}
                            alt={v.canonicalTitle}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => onRemove(v.publicId)}
                            aria-label={`حذف ${v.canonicalTitle}`}
                            className="cursor-pointer absolute top-1 end-1 w-6 h-6 rounded-full bg-zinc-950/70 text-white flex items-center justify-center"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="text-xs font-extrabold text-[var(--t-text-main)] truncate">
                          {v.canonicalTitle}
                        </div>
                        <div className="text-[11px] font-bold text-[var(--t-color-brand-red)]">
                          {formatMapPrice(v.winningOffer.pricing.realTotalToman)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="divide-y divide-[var(--t-border-divider)]">
                  {visibleRows.map((row, rIdx) => (
                    <div
                      key={`m:${row.key}`}
                      className={`px-3 py-2.5 space-y-1.5 ${
                        rIdx % 2 === 1 ? 'bg-[var(--t-bg-sunken)]/50' : 'bg-[var(--t-bg-fog)]'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-[var(--t-text-muted)]">
                        {row.label}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {mobilePairIndices.map((idx) => {
                          const isWinner = row.winnerIndices.includes(idx);
                          return (
                            <div
                              key={`m:${row.key}:${idx}`}
                              className={`px-2 py-1 rounded-lg ${
                                isWinner
                                  ? 'bg-[var(--t-status-positive-bg)]/70 text-[var(--t-status-positive-text)] font-extrabold'
                                  : 'text-[var(--t-text-main)] font-semibold'
                              }`}
                            >
                              {row.values[idx]}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 p-3 border-t border-[var(--t-border-divider)] bg-[var(--t-bg-sunken)]">
                  {mobilePairIndices.map((idx) => {
                    const v = villas[idx];
                    if (!v) return null;
                    return (
                      <a
                        key={`mcta:${v.publicId}`}
                        href={buildClickoutUrl(v.winningOffer.clickoutPath)}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[44px] px-2 rounded-xl bg-[var(--t-action-red-bg)] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1"
                      >
                        <span>رزرو در {PLATFORM_LABEL[v.winningOffer.platform]}</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
