'use client';

import {
  formatComplaintWindow,
  formatShortMillion,
  formatToman,
  PLATFORM_LABEL,
  toFaDigits,
} from '@/lib/format-fa';
import type { RankedVilla } from '@/lib/types';

interface VillaComparisonRowProps {
  villa: RankedVilla;
  nights: number;
  guests: number;
  isSelected: boolean;
  onHover: (publicId: string) => void;
  onOpenDossier: (villa: RankedVilla) => void;
}

const FALLBACK_VILLA_SVG =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 400'><rect width='600' height='400' fill='%23E2E8F0'/><path d='M120 290 L300 130 L480 290 Z' fill='%2394A3B8'/><rect x='180' y='240' width='240' height='100' fill='%23CBD5E1'/><rect x='235' y='310' width='130' height='26' rx='6' fill='%233468CC'/></svg>";

export function VillaComparisonRow({
  villa,
  nights,
  guests,
  isSelected,
  onHover,
  onOpenDossier,
}: VillaComparisonRowProps) {
  const winner = villa.winningOffer;
  const otherSummary = villa.evaluatedOffers
    .slice(1)
    .map((o) =>
      o.isAvailableForQuery
        ? `${PLATFORM_LABEL[o.platform]} ${formatShortMillion(o.pricing.realTotalToman)}`
        : `${PLATFORM_LABEL[o.platform]}: تکمیل`,
    )
    .join('، ');

  const poolClaim = villa.claims.pool_temp;

  return (
    <article
      onMouseEnter={() => onHover(villa.publicId)}
      className={`py-5 flex flex-col sm:flex-row gap-5 items-stretch border-b border-[var(--t-border-divider)] transition-colors ${
        isSelected ? 'bg-[var(--t-action-blue-soft-bg)]/35 -mx-3 px-3 rounded-lg' : ''
      }`}
    >
      <div className="relative w-full sm:w-[250px] md:w-[270px] aspect-[3/2] shrink-0 overflow-hidden rounded-md bg-[var(--t-bg-bright)]">
        <img
          src={villa.photos[0] || FALLBACK_VILLA_SVG}
          alt={villa.canonicalTitle}
          loading="lazy"
          onError={(e) => {
            if (e.currentTarget.src !== FALLBACK_VILLA_SVG) {
              e.currentTarget.src = FALLBACK_VILLA_SVG;
            }
          }}
          className="w-full h-full object-cover"
        />
        <div
          className="absolute top-2.5 start-2.5 px-2.5 py-1 text-[11px] font-semibold text-white rounded tabular-fa"
          style={{
            background: villa.doubleBookingRisk
              ? 'rgba(205, 42, 57, 0.92)'
              : 'rgba(15, 23, 43, 0.74)',
          }}
        >
          {villa.doubleBookingRisk
            ? 'هشدار تعارض تقویم بین سایت‌ها'
            : `مقایسه ${toFaDigits(villa.evaluatedOffers.length)} پلتفرم`}
        </div>
        <div
          className="absolute bottom-2.5 start-2.5 px-2 py-0.5 text-[11px] font-medium text-white rounded tabular-fa"
          style={{ background: 'rgba(15, 23, 43, 0.72)' }}
        >
          تقاطع مکانی: کاهش ابهام {toFaDigits(Math.round(villa.uncertaintyReductionPct))}٪
        </div>
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-fa">
            <span className="text-[var(--t-text-sec)]">{villa.microLocation}</span>
            <span className="px-2 py-0.5 rounded bg-[var(--t-commerce-rating-bg)] text-[var(--t-commerce-rating-fg)] font-bold">
              ★ {toFaDigits(villa.bayesianRating.toFixed(2))} بیزی (
              {toFaDigits(villa.mergedReviewsCount)} نظر)
            </span>
          </div>

          <h2 className="text-lg font-bold text-[var(--t-text-main)] m-0">
            <button
              type="button"
              onClick={() => onOpenDossier(villa)}
              className="cursor-pointer text-start hover:text-[var(--t-text-link)] transition-colors"
            >
              {villa.canonicalTitle}
            </button>
          </h2>

          <ul className="m-0 p-0 list-none flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--t-text-main)] tabular-fa">
            <li className="border-e border-[var(--t-border-divider)] pe-3">
              ظرفیت پایه {toFaDigits(winner.baseCapacity)} نفر
            </li>
            <li className="border-e border-[var(--t-border-divider)] pe-3">
              {toFaDigits(villa.bedrooms)} خواب
            </li>
            <li>{toFaDigits(villa.buildingAreaSqm)} متر بنا</li>
          </ul>

          <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span
              className={`px-2 py-0.5 rounded font-medium ${
                poolClaim?.status === 'verified'
                  ? 'bg-[var(--t-status-positive-bg)] text-[var(--t-status-positive-text)]'
                  : poolClaim?.status === 'contradicted'
                    ? 'bg-[var(--t-status-critical-bg)] text-[var(--t-status-critical-text)]'
                    : 'bg-[var(--t-commerce-perk-bg)] text-[var(--t-text-sec)]'
              }`}
            >
              {poolClaim?.status === 'verified'
                ? 'استخر آبگرم تاییدشده'
                : poolClaim?.status === 'contradicted'
                  ? 'شکایت اخیر از سردی استخر'
                  : 'وضعیت استخر نامشخص'}
            </span>

            <span className="px-2 py-0.5 rounded bg-[var(--t-commerce-perk-bg)] text-[var(--t-text-main)]">
              مهلت شکایت {PLATFORM_LABEL[winner.platform]}:{' '}
              {formatComplaintWindow(winner.complaintWindowHours)}
            </span>

            {villa.intersectsUnpavedOsmWay && (
              <span className="px-2 py-0.5 rounded bg-[var(--t-status-caution-bg)] text-[var(--t-status-caution-text)] font-medium">
                تقاطع با جاده خاکی در OSM
              </span>
            )}
          </div>
        </div>

        <p className="text-xs text-[var(--t-text-sec)] m-0 border-s-2 border-[var(--t-border-default)] ps-2.5">
          {villa.whyRanked}
        </p>
      </div>

      <div className="sm:w-[220px] shrink-0 sm:border-s border-[var(--t-border-divider)] sm:ps-5 flex flex-row sm:flex-col items-end justify-between gap-2 tabular-fa">
        <div className="text-start sm:text-end space-y-1">
          <div className="text-[11px] text-[var(--t-text-sec)]">
            جمع کل {toFaDigits(nights)} شب برای {toFaDigits(guests)} نفر
          </div>

          {villa.arbitrageSavingToman >= 200_000 && (
            <div className="flex items-center sm:justify-end gap-1.5">
              <span className="text-xs line-through text-[var(--t-commerce-discount)] font-medium">
                {formatToman(villa.highestOffer.pricing.realTotalToman)}
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--t-action-red-bg)] text-white font-semibold">
                <bdi dir="ltr">-{toFaDigits(villa.arbitrageSavingPct)}%</bdi>
              </span>
            </div>
          )}

          <div className="text-xl font-bold text-[var(--t-text-main)] leading-tight">
            {formatToman(winner.pricing.realTotalToman)}{' '}
            <span className="text-xs font-normal text-[var(--t-text-sec)]">تومان</span>
          </div>

          <div className="text-xs font-semibold text-[var(--t-status-positive-text)]">
            ارزان‌ترین در {PLATFORM_LABEL[winner.platform]} (کارمزد {toFaDigits(winner.guestFeePct)}
            ٪)
          </div>

          <div className="inline-block text-[11px] px-2 py-0.5 rounded bg-[var(--t-expressive-pay-soft-bg)] text-[var(--t-expressive-pay-on-ground)] font-medium">
            ۴ قسط ترب‌پی: هر قسط {formatShortMillion(winner.pricing.torobPayInstallmentToman)}
          </div>

          {otherSummary && (
            <div className="text-[11px] text-[var(--t-text-sec)] pt-0.5">{otherSummary}</div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenDossier(villa)}
          style={{ background: 'var(--t-action-red-bg-gradient)' }}
          className="cursor-pointer px-3.5 py-2 rounded-lg text-white text-xs font-semibold shrink-0"
        >
          مقایسه و راستی‌آزمایی
        </button>
      </div>
    </article>
  );
}
