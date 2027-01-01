'use client';

import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageSquareQuote,
  Scale,
  Star,
  Zap,
} from 'lucide-react';
import { useState } from 'react';

import {
  AMENITY_LABEL,
  formatMapPrice,
  formatToman,
  PLATFORM_LABEL,
  PROPERTY_TYPE_LABEL,
  toFaDigits,
} from '@/lib/format-fa';
import type { RankedVilla } from '@/lib/types';

interface VillaCardProps {
  villa: RankedVilla;
  nights: number;
  guests: number;
  showBaitPrice?: boolean;
  isSelected: boolean;
  isCompared?: boolean;
  compareDisabled?: boolean;
  onHover: (publicId: string) => void;
  onOpenDossier: (villa: RankedVilla) => void;
  onToggleCompare?: (villa: RankedVilla) => void;
}

const FALLBACK_SVG =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 400'><rect width='600' height='400' fill='%23E5E7EB'/><path d='M130 295 L300 135 L470 295 Z' fill='%239CA3AF'/><rect x='190' y='240' width='220' height='95' fill='%23D1D5DB'/></svg>";

export function VillaCard({
  villa,
  nights,
  guests,
  showBaitPrice = false,
  isSelected,
  isCompared = false,
  compareDisabled = false,
  onHover,
  onOpenDossier,
  onToggleCompare,
}: VillaCardProps) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const photos = villa.photos.length > 0 ? villa.photos : [FALLBACK_SVG];
  const winner = villa.winningOffer;
  const minAdvertisedBaseNight = Math.min(
    ...villa.evaluatedOffers.map((o) => o.advertisedBaseNightToman),
  );
  const poolClaim = villa.claims.pool_temp;
  const riskLevel = villa.doubleBookingRiskLevel ?? (villa.doubleBookingRisk ? 'high' : 'none');

  const visibleAmenities = (villa.amenities ?? [])
    .filter((a) => a !== 'warm_pool' && AMENITY_LABEL[a])
    .slice(0, 3);

  const cyclePhoto = (dir: 1 | -1) => {
    setPhotoIndex((prev) => (prev + dir + photos.length) % photos.length);
  };

  return (
    <article
      onMouseEnter={() => onHover(villa.publicId)}
      style={{ boxShadow: isSelected ? 'var(--t-shadow-md)' : 'var(--t-shadow-sm)' }}
      className={`group rounded-2xl bg-[var(--t-bg-fog)] border transition-[border-color,box-shadow] duration-150 p-3.5 flex flex-col sm:flex-row gap-4 items-stretch ${
        isSelected
          ? 'border-[var(--t-color-brand-red)]'
          : 'border-[var(--t-border-divider)] hover:border-[var(--t-border-strong)]'
      }`}
    >
      {/* Photo Carousel */}
      <div className="relative w-full sm:w-[232px] aspect-[4/3] shrink-0 overflow-hidden rounded-xl bg-[var(--t-bg-bright)]">
        <button
          type="button"
          onClick={() => onOpenDossier(villa)}
          className="cursor-pointer block w-full h-full p-0 border-0"
          aria-label={`مشاهده مقایسه ${villa.canonicalTitle}`}
        >
          <img
            src={photos[photoIndex] || FALLBACK_SVG}
            alt={villa.canonicalTitle}
            loading="lazy"
            onError={(e) => {
              if (e.currentTarget.src !== FALLBACK_SVG) e.currentTarget.src = FALLBACK_SVG;
            }}
            className="w-full h-full object-cover"
          />
        </button>

        {villa.propertyType && (
          <span className="absolute top-2 start-2 px-2 py-0.5 rounded-lg bg-black/65 backdrop-blur-sm text-white text-[11px] font-semibold">
            {PROPERTY_TYPE_LABEL[villa.propertyType]}
          </span>
        )}

        {riskLevel === 'high' && (
          <span className="absolute top-2 end-2 px-2 py-0.5 rounded-lg bg-[var(--t-action-red-bg)] text-white text-[10px] font-bold flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
            <span>ریسک تقویم</span>
          </span>
        )}
        {riskLevel === 'watch' && (
          <span className="absolute top-2 end-2 px-2 py-0.5 rounded-lg bg-amber-600/90 text-white text-[10px] font-bold flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
            <span>استعلام تقویم</span>
          </span>
        )}

        {onToggleCompare && (
          <button
            type="button"
            disabled={!isCompared && compareDisabled}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(villa);
            }}
            aria-pressed={isCompared}
            aria-label={isCompared ? 'حذف از مقایسه' : 'افزودن به مقایسه'}
            title={
              isCompared
                ? 'حذف از مقایسه'
                : compareDisabled
                  ? 'حداکثر ۳ اقامتگاه قابل مقایسه است'
                  : 'افزودن به مقایسه'
            }
            className={`cursor-pointer absolute bottom-2 start-2 h-7 px-2 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 backdrop-blur-sm transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
              isCompared
                ? 'bg-[var(--t-action-red-bg)] text-white shadow'
                : 'bg-zinc-950/65 hover:bg-zinc-950/85 text-white'
            }`}
          >
            {isCompared ? (
              <Check className="w-3 h-3" aria-hidden="true" />
            ) : (
              <Scale className="w-3 h-3" aria-hidden="true" />
            )}
            <span>{isCompared ? 'در مقایسه' : 'مقایسه'}</span>
          </button>
        )}

        {photos.length > 1 && (
          <>
            <button
              type="button"
              aria-label="تصویر قبلی"
              onClick={() => cyclePhoto(-1)}
              className="cursor-pointer opacity-0 group-hover:opacity-100 focus-visible:opacity-100 absolute top-1/2 -translate-y-1/2 start-2 w-7 h-7 rounded-full bg-white/90 text-zinc-900 flex items-center justify-center shadow transition-opacity"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="تصویر بعدی"
              onClick={() => cyclePhoto(1)}
              className="cursor-pointer opacity-0 group-hover:opacity-100 focus-visible:opacity-100 absolute top-1/2 -translate-y-1/2 end-2 w-7 h-7 rounded-full bg-white/90 text-zinc-900 flex items-center justify-center shadow transition-opacity"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1 pointer-events-none">
              {photos.map((url, idx) => (
                <span
                  key={url}
                  className={`h-1.5 rounded-full transition-colors ${
                    idx === photoIndex ? 'w-3.5 bg-white' : 'w-1.5 bg-white/55'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Villa Details + Inline 4-Platform Price Strip */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs tabular-fa">
            <span className="inline-flex items-center gap-1 text-[var(--t-text-sec)] truncate">
              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{villa.microLocation}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--t-commerce-rating-bg)] text-[var(--t-commerce-rating-fg)] font-bold shrink-0">
              <Star className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>{toFaDigits(villa.bayesianRating.toFixed(1).replace('.', '٫'))}</span>
              <span className="font-normal opacity-80">
                ({toFaDigits(villa.mergedReviewsCount)})
              </span>
            </span>
          </div>

          <h2 className="text-[16px] font-bold text-[var(--t-text-main)] m-0 leading-snug">
            <button
              type="button"
              onClick={() => onOpenDossier(villa)}
              className="cursor-pointer text-start hover:text-[var(--t-color-brand-red)] transition-colors"
            >
              {villa.canonicalTitle}
            </button>
          </h2>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--t-text-sec)] tabular-fa">
            <span>{toFaDigits(villa.bedrooms)} خواب</span>
            <span>·</span>
            <span>{toFaDigits(villa.buildingAreaSqm)} متر</span>
            <span>·</span>
            <span>ظرفیت پایه {toFaDigits(winner.baseCapacity)} نفر</span>
            {villa.hasBaseCapacitySpread && (
              <span className="text-[11px] font-semibold text-[var(--t-status-caution-text)]">
                (اختلاف ظرفیت بین سایت‌ها)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-0.5">
            {winner.isInstantBook && (
              <span className="px-2 py-0.5 rounded-md bg-[var(--t-status-info-bg)] text-[var(--t-status-info-text)] font-semibold inline-flex items-center gap-0.5">
                <Zap className="w-3 h-3" aria-hidden="true" />
                <span>رزرو فوری</span>
              </span>
            )}
            {poolClaim?.status === 'verified' && (
              <span className="px-2 py-0.5 rounded-md bg-[var(--t-status-positive-bg)] text-[var(--t-status-positive-text)] font-semibold">
                استخر آبگرم تاییدشده
              </span>
            )}
            {poolClaim?.status === 'contradicted' && (
              <span className="px-2 py-0.5 rounded-md bg-[var(--t-status-caution-bg)] text-[var(--t-status-caution-text)] font-semibold">
                استعلام گرمای استخر
              </span>
            )}
            {villa.intersectsUnpavedOsmWay && (
              <span className="px-2 py-0.5 rounded-md bg-[var(--t-status-caution-bg)] text-[var(--t-status-caution-text)] font-medium">
                مسیر بخشی خاکی
              </span>
            )}
            {villa.relaxReason && (
              <span className="px-2 py-0.5 rounded-md bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] font-semibold">
                {villa.relaxReason}
              </span>
            )}
            {visibleAmenities.map((key) => (
              <span
                key={key}
                className="px-2 py-0.5 rounded-md bg-[var(--t-commerce-perk-bg)] text-[var(--t-text-sec)] font-medium"
              >
                {AMENITY_LABEL[key]}
              </span>
            ))}
          </div>

          {/* Evidence-Grounded Verbatim Quote Strip (only rendered when evidence matched) */}
          {villa.evidenceHighlight && (
            <div className="mt-1 px-2.5 py-1.5 rounded-lg bg-[var(--t-status-positive-bg)]/60 border border-[var(--t-status-positive-text)]/15 text-[11px] text-[var(--t-text-main)] flex items-start gap-1.5 leading-snug">
              <MessageSquareQuote
                className="w-3.5 h-3.5 text-[var(--t-status-positive-text)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="m-0 line-clamp-1 sm:line-clamp-2 min-w-0">
                <span className="font-bold text-[var(--t-status-positive-text)]">
                  {villa.evidenceHighlight.platform
                    ? `نظر ${PLATFORM_LABEL[villa.evidenceHighlight.platform]}: `
                    : 'شاهد تاییدشده: '}
                </span>
                <span>«{villa.evidenceHighlight.quote}»</span>
              </p>
            </div>
          )}
        </div>

        {/* Torob Multi-Seller Comparison Strip */}
        <div className="pt-2 border-t border-[var(--t-border-divider)] flex flex-wrap items-center gap-1.5 tabular-fa">
          {villa.evaluatedOffers.map((offer) => {
            const isBest =
              offer.platformOfferId === winner.platformOfferId && offer.isBookableForQuery;
            const statusText = !offer.isAvailableForQuery
              ? 'تکمیل'
              : !offer.pricing.minStaySatisfied
                ? `حداقل ${toFaDigits(offer.pricing.minStayRequired)} شب`
                : formatMapPrice(offer.pricing.realTotalToman);

            return (
              <button
                key={offer.platformOfferId}
                type="button"
                onClick={() => onOpenDossier(villa)}
                className={`cursor-pointer px-2 py-0.5 rounded-lg text-[11px] border flex items-center gap-1 transition-colors ${
                  isBest
                    ? 'bg-[var(--t-status-positive-bg)] border-[var(--t-status-positive-text)]/25 text-[var(--t-status-positive-text)] font-bold'
                    : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-divider)] text-[var(--t-text-sec)] hover:border-[var(--t-border-strong)]'
                }`}
              >
                <span>{PLATFORM_LABEL[offer.platform]}:</span>
                <span>{statusText}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Best Price CTA Column */}
      <div className="sm:w-[204px] shrink-0 sm:border-s border-[var(--t-border-divider)] sm:ps-4 flex flex-row sm:flex-col items-end justify-between gap-2.5 tabular-fa">
        <div className="text-start sm:text-end space-y-1 w-full">
          <div className="text-[11px] text-[var(--t-text-sec)]">
            جمع کل{' '}
            {winner.pricing.jalaliRangeLabel
              ? `${winner.pricing.jalaliRangeLabel} (${toFaDigits(nights)} شب) · ${toFaDigits(guests)} نفر`
              : `${toFaDigits(nights)} شب · ${toFaDigits(guests)} نفر`}
          </div>

          {showBaitPrice && (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--t-status-critical-bg)] text-[var(--t-status-critical-text)] text-[10px] font-bold">
              <span>پایه وسط‌هفته: شبی {formatMapPrice(minAdvertisedBaseNight)}</span>
            </div>
          )}

          {winner.pricing.lastMinuteDiscountToman > 0 && (
            <div className="text-[10px] font-bold text-[var(--t-status-positive-text)]">
              شامل تخفیف لحظه‌آخری این تاریخ
            </div>
          )}

          {villa.arbitrageSavingToman >= 250_000 && (
            <div className="flex items-center sm:justify-end gap-1.5">
              <span className="text-xs line-through text-[var(--t-text-muted)]">
                {formatToman(villa.highestOffer.pricing.realTotalToman)}
              </span>
              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] font-bold">
                {toFaDigits(villa.arbitrageSavingPct)}٪ ارزان‌تر
              </span>
            </div>
          )}

          <div className="text-lg sm:text-xl font-extrabold text-[var(--t-text-main)] leading-none">
            {formatToman(winner.pricing.realTotalToman)}{' '}
            <span className="text-xs font-medium text-[var(--t-text-sec)]">تومان</span>
          </div>

          <div className="text-[11px] font-semibold text-[var(--t-status-positive-text)]">
            شبی {formatMapPrice(Math.round(winner.pricing.realTotalToman / Math.max(1, nights)))} ·
            سهم هر نفر {formatMapPrice(winner.pricing.perPersonToman)}
          </div>

          <div className="text-[11px] text-[var(--t-text-sec)]">
            در{' '}
            <strong className="text-[var(--t-text-main)]">{PLATFORM_LABEL[winner.platform]}</strong>{' '}
            (کارمزد {toFaDigits(winner.guestFeePct)}٪)
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenDossier(villa)}
          className="cursor-pointer w-auto sm:w-full h-9 px-3.5 rounded-xl bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] active:scale-[0.97] text-white text-xs font-bold transition-[background-color,transform] duration-150 shrink-0"
        >
          مقایسه {toFaDigits(villa.evaluatedOffers.length)} سایت
        </button>
      </div>
    </article>
  );
}
