'use client';

import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Scale,
  Share2,
  ShieldAlert,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { buildClickoutUrl, fetchVillaDateShifts, fetchVillaLiveQuotes } from '@/lib/api-client';
import {
  CANCELLATION_LABEL,
  formatComplaintWindow,
  formatFreshnessLabel,
  formatMapPrice,
  formatMillionLabel,
  formatToman,
  PLATFORM_LABEL,
  PROPERTY_TYPE_LABEL,
  toFaDigits,
} from '@/lib/format-fa';
import {
  addDaysIso,
  buildQuickDatePresets,
  formatJalaliRangeFa,
  getDefaultUpcomingWeekend,
} from '@/lib/jalali-dates';
import type {
  ClaimStatus,
  LiveQuoteResult,
  RankedVilla,
  StayDayType,
  VillaDateShiftsResponse,
  VillaSearchParams,
} from '@/lib/types';

interface VillaDossierDrawerProps {
  villa: RankedVilla | null;
  params: VillaSearchParams;
  isCompared?: boolean;
  compareDisabled?: boolean;
  onToggleCompare?: (villa: RankedVilla) => void;
  onUpdateParams: (patch: Partial<VillaSearchParams>) => void;
  onClose: () => void;
}

const PILLARS: ReadonlyArray<{ key: string; title: string }> = [
  { key: 'pool_temp', title: 'گرمای استخر و تصفیه' },
  { key: 'road_asphalt', title: 'آسفالت و دسترسی' },
  { key: 'power_water_stability', title: 'برق و فشار آب' },
  { key: 'mobile_signal_4g', title: 'آنتن‌دهی ۴G و اینترنت' },
  { key: 'no_stairs_elderly', title: 'دسترسی همکف و پله‌ها' },
];

const STATUS_META: Record<ClaimStatus, { label: string; bg: string; text: string }> = {
  verified: {
    label: 'تاییدشده',
    bg: 'var(--t-status-positive-bg)',
    text: 'var(--t-status-positive-text)',
  },
  conflict: {
    label: 'گزارش‌های متفاوت',
    bg: 'var(--t-status-caution-bg)',
    text: 'var(--t-status-caution-text)',
  },
  contradicted: {
    label: 'نیازمند استعلام',
    bg: 'var(--t-status-caution-bg)',
    text: 'var(--t-status-caution-text)',
  },
  unverified: {
    label: 'بدون گزارش',
    bg: 'var(--t-status-info-bg)',
    text: 'var(--t-status-info-text)',
  },
};

const FALLBACK_SVG =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 500'><rect width='800' height='500' fill='%23E5E7EB'/><path d='M180 370 L400 170 L620 370 Z' fill='%239CA3AF'/><rect x='255' y='300' width='290' height='120' fill='%23D1D5DB'/></svg>";

export function VillaDossierDrawer({
  villa,
  params,
  isCompared = false,
  compareDisabled = false,
  onToggleCompare,
  onUpdateParams,
  onClose,
}: VillaDossierDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [quotesState, setQuotesState] = useState<{
    villaId: string;
    quotes: LiveQuoteResult[];
  }>({ villaId: '', quotes: [] });
  const [dateShiftState, setDateShiftState] = useState<{
    key: string;
    data: VillaDateShiftsResponse | null;
  }>({ key: '', data: null });
  const [expandedBreakdownId, setExpandedBreakdownId] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [photoState, setPhotoState] = useState<{ villaId: string; idx: number }>({
    villaId: '',
    idx: 0,
  });

  const childrenUnder5 = params.childrenUnder5 ?? 0;
  const adults = params.adults ?? Math.max(1, params.guests - childrenUnder5);
  const totalGuests = adults + childrenUnder5;
  const activeDayType: StayDayType = params.dayType ?? (params.isWeekend ? 'weekend' : 'weekday');
  const defaultWknd = getDefaultUpcomingWeekend();
  const activeCheckIn =
    params.checkIn ?? villa?.winningOffer.pricing.checkIn ?? defaultWknd.checkIn;
  const activeCheckOut =
    params.checkOut ??
    villa?.winningOffer.pricing.checkOut ??
    addDaysIso(activeCheckIn, params.nights);
  const activeRangeLabel =
    villa?.winningOffer.pricing.jalaliRangeLabel ??
    formatJalaliRangeFa(activeCheckIn, activeCheckOut);
  const quickPresets = buildQuickDatePresets();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (villa && !dlg.open) dlg.showModal();
    else if (!villa && dlg.open) dlg.close();
  }, [villa]);

  useEffect(() => {
    if (!villa) return;
    let cancelled = false;
    const targetId = villa.publicId;
    void fetchVillaLiveQuotes(targetId, {
      guests: totalGuests,
      adults,
      childrenUnder5,
      nights: params.nights,
      isWeekend: params.isWeekend,
      dayType: activeDayType,
      checkIn: activeCheckIn,
      checkOut: activeCheckOut,
    })
      .then((quotes) => {
        if (!cancelled) setQuotesState({ villaId: targetId, quotes });
      })
      .catch(() => {
        if (!cancelled) setQuotesState({ villaId: targetId, quotes: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [
    villa,
    totalGuests,
    adults,
    childrenUnder5,
    params.nights,
    params.isWeekend,
    activeDayType,
    activeCheckIn,
    activeCheckOut,
  ]);

  const liveQuotes = villa && quotesState.villaId === villa.publicId ? quotesState.quotes : [];
  const liveByOfferId = new Map(liveQuotes.map((q) => [q.platformOfferId, q]));
  const freshestSec =
    liveQuotes.length > 0 ? Math.min(...liveQuotes.map((q) => q.freshnessSec)) : null;

  const shiftRequestKey = villa
    ? `${villa.publicId}:${activeCheckIn}:${activeCheckOut}:${totalGuests}:${childrenUnder5}`
    : '';

  useEffect(() => {
    if (!villa) return;
    const controller = new AbortController();
    void fetchVillaDateShifts(
      villa.publicId,
      {
        guests: totalGuests,
        adults,
        childrenUnder5,
        nights: params.nights,
        isWeekend: params.isWeekend,
        dayType: activeDayType,
        checkIn: activeCheckIn,
        checkOut: activeCheckOut,
      },
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setDateShiftState({ key: shiftRequestKey, data });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDateShiftState({ key: shiftRequestKey, data: null });
        }
      });

    return () => controller.abort();
  }, [
    villa,
    shiftRequestKey,
    totalGuests,
    adults,
    childrenUnder5,
    params.nights,
    params.isWeekend,
    activeDayType,
    activeCheckIn,
    activeCheckOut,
  ]);

  const activeDateShifts =
    villa && dateShiftState.key === shiftRequestKey ? dateShiftState.data : null;
  const bestShift = activeDateShifts?.bestShift ?? null;

  const handleAdjustGuests = (nextAdults: number, nextChildren: number) => {
    const safeAdults = Math.min(20, Math.max(1, nextAdults));
    const safeChildren = Math.min(Math.max(0, 20 - safeAdults), Math.max(0, nextChildren));
    onUpdateParams({
      adults: safeAdults,
      childrenUnder5: safeChildren,
      guests: safeAdults + safeChildren,
    });
  };

  const handleShareForGroup = async () => {
    if (!villa || typeof window === 'undefined') return;
    const shareUrl = window.location.href;
    const w = villa.winningOffer;
    const summaryText = [
      `${villa.canonicalTitle} (${villa.microLocation})`,
      `تاریخ: ${activeRangeLabel} (${toFaDigits(params.nights)} شب) · ${toFaDigits(totalGuests)} نفر`,
      `جمع واقعی: ${formatToman(w.pricing.realTotalToman)} تومان در ${PLATFORM_LABEL[w.platform]} (سهم هر نفر: ${formatMapPrice(w.pricing.perPersonToman)})`,
      shareUrl,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2400);
    } catch {
      // Clipboard blocked in non-secure context; no-op.
    }
  };

  const photos = villa && villa.photos.length > 0 ? villa.photos : [FALLBACK_SVG];
  const activePhotoIndex = villa && photoState.villaId === villa.publicId ? photoState.idx : 0;
  const safePhotoIndex = Math.min(activePhotoIndex, photos.length - 1);

  const cyclePhoto = (dir: 1 | -1) => {
    if (!villa) return;
    setPhotoState({
      villaId: villa.publicId,
      idx: (safePhotoIndex + dir + photos.length) % photos.length,
    });
  };

  const reportedPillars = villa
    ? PILLARS.filter((p) => {
        const st = villa.claims[p.key]?.status ?? 'unverified';
        return st !== 'unverified';
      })
    : [];
  const unverifiedPillars = villa
    ? PILLARS.filter((p) => (villa.claims[p.key]?.status ?? 'unverified') === 'unverified')
    : [];

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-label="جزئیات و مقایسه قیمت ویلا"
      className="m-0 mt-auto sm:mt-0 sm:ms-auto h-[92vh] sm:h-full max-h-none w-full max-w-2xl rounded-t-3xl sm:rounded-none bg-[var(--t-bg-fog)] text-[var(--t-text-main)] border-0 sm:border-s border-[var(--t-border-default)] p-0 backdrop:bg-black/50 overflow-y-auto"
    >
      {villa && (
        <div className="pb-24 sm:pb-10">
          {/* Full-Bleed Hero Gallery */}
          <div className="relative w-full aspect-[16/10] bg-[var(--t-bg-bright)] overflow-hidden">
            <img
              src={photos[safePhotoIndex] || FALLBACK_SVG}
              alt={`${villa.canonicalTitle} - تصویر ${toFaDigits(safePhotoIndex + 1)}`}
              onError={(e) => {
                if (e.currentTarget.src !== FALLBACK_SVG) e.currentTarget.src = FALLBACK_SVG;
              }}
              className="w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/55 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />

            {/* Top Floating Actions */}
            <div className="absolute top-3.5 inset-x-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {villa.propertyType && (
                  <span className="px-2.5 py-1 rounded-lg bg-zinc-950/75 text-white text-xs font-semibold">
                    {PROPERTY_TYPE_LABEL[villa.propertyType]}
                  </span>
                )}
                {photos.length > 1 && (
                  <span className="px-2 py-1 rounded-lg bg-zinc-950/75 text-white/95 text-[11px] font-semibold tabular-fa">
                    {toFaDigits(safePhotoIndex + 1)} / {toFaDigits(photos.length)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {onToggleCompare && (
                  <button
                    type="button"
                    disabled={!isCompared && compareDisabled}
                    onClick={() => onToggleCompare(villa)}
                    aria-pressed={isCompared}
                    className={`cursor-pointer h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 ${
                      isCompared
                        ? 'bg-[var(--t-action-red-bg)] text-white'
                        : 'bg-zinc-950/75 hover:bg-zinc-950/90 text-white'
                    }`}
                  >
                    {isCompared ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{isCompared ? 'در مقایسه' : 'مقایسه'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleShareForGroup()}
                  className="cursor-pointer h-9 px-3 rounded-xl bg-zinc-950/75 hover:bg-zinc-950/90 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  {copiedShare ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                      <span>کپی شد</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>اشتراک‌گذاری</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن"
                  className="cursor-pointer w-9 h-9 rounded-xl bg-zinc-950/75 hover:bg-zinc-950/90 text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Gallery Prev / Next Controls */}
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="تصویر قبلی"
                  onClick={() => cyclePhoto(-1)}
                  className="cursor-pointer absolute top-1/2 -translate-y-1/2 start-3 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="تصویر بعدی"
                  onClick={() => cyclePhoto(1)}
                  className="cursor-pointer absolute top-1/2 -translate-y-1/2 end-3 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          {/* Thumbnail Strip */}
          {photos.length > 1 && (
            <div className="px-5 sm:px-7 pt-3 flex items-center gap-2 overflow-x-auto">
              {photos.slice(0, 6).map((url, idx) => {
                const isActive = idx === safePhotoIndex;
                return (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setPhotoState({ villaId: villa.publicId, idx })}
                    aria-label={`نمایش تصویر ${toFaDigits(idx + 1)}`}
                    className={`cursor-pointer relative w-16 h-11 rounded-lg overflow-hidden shrink-0 border-2 transition-opacity ${
                      isActive
                        ? 'border-[var(--t-color-brand-red)] opacity-100'
                        : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Main Content Body */}
          <div className="px-5 sm:px-7 pt-5 space-y-6">
            {/* Title, Location, Rating & Core Specs */}
            <header className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-fa">
                <span className="inline-flex items-center gap-1 text-[var(--t-text-sec)]">
                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {villa.microLocation} ·{' '}
                    {toFaDigits(Math.round(villa.distanceToFreewayM / 100) / 10)} کیلومتر تا آزادراه
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--t-commerce-rating-bg)] text-[var(--t-commerce-rating-fg)] font-bold">
                  <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                  <span>{toFaDigits(villa.bayesianRating.toFixed(1).replace('.', '٫'))}</span>
                  <span className="font-normal opacity-80">
                    ({toFaDigits(villa.mergedReviewsCount)} نظر)
                  </span>
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--t-text-main)] m-0 leading-snug">
                {villa.canonicalTitle}
              </h2>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--t-text-sec)] tabular-fa">
                <span>{toFaDigits(villa.bedrooms)} خواب</span>
                <span className="text-[var(--t-border-strong)]">·</span>
                <span>{toFaDigits(villa.buildingAreaSqm)} متر بنا</span>
                <span className="text-[var(--t-border-strong)]">·</span>
                <span>ظرفیت پایه {toFaDigits(villa.winningOffer.baseCapacity)} نفر</span>
                {villa.winningOffer.isInstantBook && (
                  <>
                    <span className="text-[var(--t-border-strong)]">·</span>
                    <span className="text-[var(--t-status-info-text)] font-semibold inline-flex items-center gap-0.5">
                      <Zap className="w-3 h-3" aria-hidden="true" />
                      <span>رزرو فوری</span>
                    </span>
                  </>
                )}
              </div>
            </header>

            {/* Winning Price Spotlight Band */}
            <div className="p-4 rounded-2xl bg-[var(--t-bg-sunken)] border border-[var(--t-border-default)] flex flex-wrap items-center justify-between gap-4 tabular-fa">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--t-text-sec)]">
                  <span>
                    بهترین قیمت نهایی در{' '}
                    <strong className="text-[var(--t-text-main)]">
                      {PLATFORM_LABEL[villa.winningOffer.platform]}
                    </strong>
                  </span>
                  {villa.arbitrageSavingToman >= 250_000 && (
                    <span className="px-2 py-0.5 rounded-md bg-[var(--t-status-positive-bg)] text-[var(--t-status-positive-text)] text-[11px] font-bold">
                      {formatMillionLabel(villa.arbitrageSavingToman)} ارزان‌تر
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-extrabold text-[var(--t-text-main)] leading-none">
                    {formatToman(villa.winningOffer.pricing.realTotalToman)}
                  </span>
                  <span className="text-xs font-medium text-[var(--t-text-sec)]">تومان</span>
                  {villa.arbitrageSavingToman >= 250_000 && (
                    <span className="text-xs line-through text-[var(--t-text-muted)]">
                      {formatToman(villa.highestOffer.pricing.realTotalToman)}
                    </span>
                  )}
                </div>

                <div className="text-xs text-[var(--t-status-positive-text)] font-semibold">
                  سهم هر نفر: {formatMapPrice(villa.winningOffer.pricing.perPersonToman)}
                  <span className="text-[var(--t-text-muted)] font-normal">
                    {' '}
                    · {activeRangeLabel} ({toFaDigits(params.nights)} شب، {toFaDigits(totalGuests)}{' '}
                    نفر)
                  </span>
                </div>
              </div>

              <a
                href={buildClickoutUrl(villa.winningOffer.clickoutPath)}
                target="_blank"
                rel="noreferrer"
                className={`h-11 px-5 rounded-xl active:scale-[0.98] text-sm font-bold inline-flex items-center gap-2 transition-[background-color,transform] duration-150 shrink-0 ${
                  villa.winningOffer.isStaleRiskOffer
                    ? 'bg-[var(--t-status-caution-bg)] border border-[var(--t-status-caution-text)]/35 text-[var(--t-status-caution-text)] hover:opacity-90'
                    : 'bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] text-white'
                }`}
              >
                <span>
                  {villa.winningOffer.isStaleRiskOffer
                    ? `استعلام تقویم در ${PLATFORM_LABEL[villa.winningOffer.platform]}`
                    : villa.winningOffer.isSimulatedListing
                      ? `مشاهده در ${PLATFORM_LABEL[villa.winningOffer.platform]}`
                      : `رزرو در ${PLATFORM_LABEL[villa.winningOffer.platform]}`}
                </span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>

            {/* Whisper-quiet Conditional Date-Shift Arbitrage Strip (only when >=10% / >=1M saved or resolves unavailability) */}
            {bestShift && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[var(--t-status-positive-bg)]/75 border border-[var(--t-status-positive-text)]/20 flex flex-wrap items-center justify-between gap-2.5 text-xs tabular-fa">
                <div className="flex items-center gap-2 min-w-0 text-[var(--t-status-positive-text)]">
                  <CalendarClock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="leading-relaxed">
                    {bestShift.solvesUnavailability ? (
                      <>
                        در تاریخ فعلی تکمیل است؛ با{' '}
                        <strong>{toFaDigits(Math.abs(bestShift.offsetDays))} روز</strong> جابه‌جایی (
                        <strong>{bestShift.jalaliRangeLabel}</strong>) با قیمت{' '}
                        <strong>{formatMillionLabel(bestShift.realTotalToman)}</strong> آزاد است.
                      </>
                    ) : (
                      <>
                        با <strong>{toFaDigits(Math.abs(bestShift.offsetDays))} روز</strong>{' '}
                        جابه‌جایی (<strong>{bestShift.jalaliRangeLabel}</strong>)، همین ویلا{' '}
                        <strong>{formatMillionLabel(bestShift.savingToman)}</strong> (
                        {toFaDigits(bestShift.savingPct)}٪) ارزان‌تر است.
                      </>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateParams({
                      checkIn: bestShift.checkIn,
                      checkOut: bestShift.checkOut,
                      nights: bestShift.nights,
                      dayType: bestShift.dayType,
                      isWeekend: bestShift.dayType !== 'weekday',
                    })
                  }
                  className="cursor-pointer h-8 px-3 rounded-lg bg-[var(--t-bg-fog)] border border-[var(--t-status-positive-text)]/30 text-[var(--t-status-positive-text)] hover:bg-[var(--t-status-positive-text)] hover:text-white text-[11px] font-bold transition-colors shrink-0"
                >
                  اعمال این تاریخ
                </button>
              </div>
            )}

            {/* Inline Stay Adjuster (hairline-separated, no nested box) */}
            <div className="py-3 border-y border-[var(--t-border-divider)] flex flex-wrap items-center justify-between gap-3 text-xs tabular-fa">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="text-[var(--t-text-sec)]">بزرگسال</span>
                  <button
                    type="button"
                    aria-label="کاهش بزرگسال"
                    onClick={() => handleAdjustGuests(adults - 1, childrenUnder5)}
                    className="cursor-pointer w-7 h-7 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold transition-colors"
                  >
                    −
                  </button>
                  <span className="w-5 text-center font-bold">{toFaDigits(adults)}</span>
                  <button
                    type="button"
                    aria-label="افزایش بزرگسال"
                    onClick={() => handleAdjustGuests(adults + 1, childrenUnder5)}
                    className="cursor-pointer w-7 h-7 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold transition-colors"
                  >
                    +
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[var(--t-text-sec)]">کودک زیر ۵ سال</span>
                  <button
                    type="button"
                    aria-label="کاهش کودک"
                    onClick={() => handleAdjustGuests(adults, childrenUnder5 - 1)}
                    className="cursor-pointer w-7 h-7 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold transition-colors"
                  >
                    −
                  </button>
                  <span className="w-5 text-center font-bold">{toFaDigits(childrenUnder5)}</span>
                  <button
                    type="button"
                    aria-label="افزایش کودک"
                    onClick={() => handleAdjustGuests(adults, childrenUnder5 + 1)}
                    className="cursor-pointer w-7 h-7 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold transition-colors"
                  >
                    +
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[var(--t-text-sec)]">شب</span>
                  <button
                    type="button"
                    aria-label="کاهش شب"
                    onClick={() => {
                      const nextN = Math.max(1, params.nights - 1);
                      onUpdateParams({
                        nights: nextN,
                        checkIn: activeCheckIn,
                        checkOut: addDaysIso(activeCheckIn, nextN),
                      });
                    }}
                    className="cursor-pointer w-7 h-7 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold transition-colors"
                  >
                    −
                  </button>
                  <span className="w-5 text-center font-bold">{toFaDigits(params.nights)}</span>
                  <button
                    type="button"
                    aria-label="افزایش شب"
                    onClick={() => {
                      const nextN = Math.min(14, params.nights + 1);
                      onUpdateParams({
                        nights: nextN,
                        checkIn: activeCheckIn,
                        checkOut: addDaysIso(activeCheckIn, nextN),
                      });
                    }}
                    className="cursor-pointer w-7 h-7 rounded-lg border border-[var(--t-border-default)] hover:bg-[var(--t-bg-bright)] font-bold transition-colors"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-[var(--t-bg-sunken)] p-1 rounded-xl">
                {quickPresets.slice(0, 4).map((p) => {
                  const isActive = p.checkIn === activeCheckIn && p.checkOut === activeCheckOut;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onUpdateParams({
                          checkIn: p.checkIn,
                          checkOut: p.checkOut,
                          nights: p.nights,
                          dayType: p.dayType,
                          isWeekend: p.dayType !== 'weekday',
                        })
                      }
                      className={`cursor-pointer px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        isActive
                          ? 'bg-[var(--t-bg-fog)] text-[var(--t-text-main)] shadow-sm'
                          : 'text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Actionable Alerts (only when relevant) */}
            {(villa.capacityExceeded || villa.doubleBookingDetail || villa.tradeoffNote) && (
              <div className="space-y-2.5">
                {villa.capacityExceeded && villa.maxAllowedGuests && (
                  <div className="p-3 rounded-xl bg-[var(--t-status-caution-bg)] text-[var(--t-status-caution-text)] text-xs flex items-start gap-2.5 leading-relaxed tabular-fa">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      حداکثر ظرفیت مجاز این اقامتگاه{' '}
                      <strong>{toFaDigits(villa.maxAllowedGuests)} نفر</strong> است؛ قیمت‌های زیر بر
                      اساس حداکثر ظرفیت مجاز محاسبه شده‌اند.
                    </span>
                  </div>
                )}

                {villa.doubleBookingDetail && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-start gap-2.5 leading-relaxed tabular-fa ${
                      villa.doubleBookingRiskLevel === 'high'
                        ? 'bg-[var(--t-status-critical-bg)] text-[var(--t-status-critical-text)]'
                        : 'bg-[var(--t-status-caution-bg)] text-[var(--t-status-caution-text)]'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{villa.doubleBookingDetail}</span>
                  </div>
                )}

                {villa.tradeoffNote && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[var(--t-status-info-bg)] text-[var(--t-status-info-text)] text-xs flex items-start gap-2.5 leading-relaxed tabular-fa">
                    <Scale className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{villa.tradeoffNote}</span>
                  </div>
                )}
              </div>
            )}

            {/* 4-Platform Comparison Table/List */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[var(--t-text-main)] m-0 tabular-fa">
                  مقایسه قیمت در {toFaDigits(villa.evaluatedOffers.length)} سایت
                </h3>
                {freshestSec !== null && (
                  <span className="text-[11px] text-[var(--t-text-muted)] inline-flex items-center gap-1 tabular-fa">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    <span>به‌روزرسانی {formatFreshnessLabel(freshestSec)}</span>
                  </span>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--t-border-divider)] divide-y divide-[var(--t-border-divider)] overflow-hidden tabular-fa">
                {villa.evaluatedOffers.map((o) => {
                  const isStale = Boolean(o.isStaleRiskOffer);
                  const isBest =
                    o.platformOfferId === villa.winningOffer.platformOfferId &&
                    o.isBookableForQuery &&
                    !isStale;
                  const live = liveByOfferId.get(o.platformOfferId);

                  return (
                    <div
                      key={o.platformOfferId}
                      className={`p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3 ${
                        isStale
                          ? 'bg-[var(--t-status-caution-bg)]/40'
                          : isBest
                            ? 'bg-[var(--t-status-positive-bg)]/45'
                            : 'bg-[var(--t-bg-fog)]'
                      }`}
                    >
                      <div className="space-y-1 min-w-[200px] flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--t-text-main)]">
                            {PLATFORM_LABEL[o.platform]}
                          </span>
                          {isStale ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--t-status-caution-bg)] text-[var(--t-status-caution-text)] font-bold">
                              تقویم کهنه (استعلام فوری)
                            </span>
                          ) : (
                            isBest && (
                              <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--t-status-positive-bg)] text-[var(--t-status-positive-text)] font-bold">
                                ارزان‌ترین
                              </span>
                            )
                          )}
                          {o.isInstantBook && !isStale && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--t-status-info-bg)] text-[var(--t-status-info-text)] font-semibold inline-flex items-center gap-0.5">
                              <Zap className="w-2.5 h-2.5" aria-hidden="true" />
                              <span>فوری</span>
                            </span>
                          )}
                          {!o.isAvailableForQuery ? (
                            <span className="text-[10px] text-[var(--t-status-critical-text)] font-semibold">
                              تکمیل ظرفیت
                            </span>
                          ) : !o.pricing.minStaySatisfied ? (
                            <span className="text-[10px] text-[var(--t-status-caution-text)] font-semibold">
                              حداقل {toFaDigits(o.pricing.minStayRequired)} شب
                            </span>
                          ) : null}
                        </div>

                        {o.pricing.nightlyBreakdown && o.pricing.nightlyBreakdown.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                            {o.pricing.nightlyBreakdown.slice(0, 4).map((night) => (
                              <span
                                key={night.date}
                                className={`px-1.5 py-0.5 rounded-md border ${
                                  !night.available
                                    ? 'bg-[var(--t-status-critical-bg)]/60 border-[var(--t-status-critical-text)]/20 text-[var(--t-status-critical-text)] line-through'
                                    : night.dayKind === 'peak'
                                      ? 'bg-[var(--t-status-caution-bg)] border-[var(--t-status-caution-text)]/20 text-[var(--t-status-caution-text)]'
                                      : 'bg-[var(--t-bg-sunken)] border-[var(--t-border-divider)] text-[var(--t-text-sec)]'
                                }`}
                              >
                                {night.jalaliLabel}: {formatMapPrice(night.priceToman)}
                              </span>
                            ))}
                            {o.pricing.nightlyBreakdown.length > 4 && (
                              <span className="text-[var(--t-text-muted)]">
                                +{toFaDigits(o.pricing.nightlyBreakdown.length - 4)} شب دیگر
                              </span>
                            )}
                          </div>
                        )}

                        <div className="text-[11px] text-[var(--t-text-sec)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>اقامت {formatMillionLabel(o.pricing.staySubtotalToman)}</span>
                          {o.pricing.lastMinuteDiscountToman > 0 && (
                            <span className="text-[var(--t-status-positive-text)] font-semibold">
                              (تخفیف لحظه‌آخری)
                            </span>
                          )}
                          {o.pricing.extraGuestCostToman > 0 && (
                            <span>
                              + نفر اضافه {formatMillionLabel(o.pricing.extraGuestCostToman)} (
                              {toFaDigits(o.pricing.extraGuestsCount)} نفر)
                            </span>
                          )}
                          <span>
                            + کارمزد {toFaDigits(o.guestFeePct)}٪ (
                            {formatMillionLabel(o.pricing.guestCommissionToman)})
                          </span>
                          {o.pricing.freeChildrenCount > 0 && (
                            <span className="text-[var(--t-status-positive-text)] font-semibold">
                              · {toFaDigits(o.pricing.freeChildrenCount)} کودک رایگان
                            </span>
                          )}
                          {o.pricing.promoDiscountToman > 0 && (
                            <span className="text-[var(--t-status-positive-text)] font-semibold">
                              · با تخفیف سایت
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-[var(--t-text-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>مهلت شکایت: {formatComplaintWindow(o.complaintWindowHours)}</span>
                          {o.cancellationTier && (
                            <>
                              <span>·</span>
                              <span>{CANCELLATION_LABEL[o.cancellationTier]}</span>
                            </>
                          )}
                          {o.installmentLabel && (
                            <>
                              <span>·</span>
                              <span className="text-[var(--t-expressive-pay-on-ground)] font-semibold">
                                {o.installmentLabel}
                              </span>
                            </>
                          )}
                          {live && (
                            <>
                              <span>·</span>
                              <span>{formatFreshnessLabel(live.freshnessSec)}</span>
                            </>
                          )}
                          <span>·</span>
                          <button
                            type="button"
                            aria-expanded={expandedBreakdownId === o.platformOfferId}
                            onClick={() =>
                              setExpandedBreakdownId((prev) =>
                                prev === o.platformOfferId ? null : o.platformOfferId,
                              )
                            }
                            className="cursor-pointer inline-flex items-center gap-0.5 font-semibold text-[var(--t-text-sec)] hover:text-[var(--t-text-main)]"
                          >
                            <span>جزئیات محاسبه</span>
                            <ChevronDown
                              className={`w-3 h-3 transition-transform ${
                                expandedBreakdownId === o.platformOfferId ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>

                        {/* Baymard Transparent Price Breakdown Accordion */}
                        {expandedBreakdownId === o.platformOfferId && (
                          <div className="mt-2 p-2.5 rounded-xl bg-[var(--t-bg-sunken)] border border-[var(--t-border-divider)] space-y-1 text-[11px]">
                            <div className="flex justify-between gap-2 text-[var(--t-text-sec)]">
                              <span>
                                اقامت {toFaDigits(params.nights)} شب (ظرفیت پایه{' '}
                                {toFaDigits(o.baseCapacity)} نفر)
                              </span>
                              <span className="font-semibold text-[var(--t-text-main)]">
                                {formatToman(o.pricing.staySubtotalToman)} تومان
                              </span>
                            </div>
                            {o.pricing.lastMinuteDiscountToman > 0 && (
                              <div className="flex justify-between gap-2 text-[var(--t-status-positive-text)]">
                                <span>تخفیف لحظه‌آخری این تاریخ</span>
                                <span className="font-semibold">
                                  − {formatToman(o.pricing.lastMinuteDiscountToman)} تومان
                                </span>
                              </div>
                            )}
                            {o.pricing.multiNightDiscountToman > 0 && (
                              <div className="flex justify-between gap-2 text-[var(--t-status-positive-text)]">
                                <span>تخفیف اقامت چندشبه</span>
                                <span className="font-semibold">
                                  − {formatToman(o.pricing.multiNightDiscountToman)} تومان
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between gap-2 text-[var(--t-text-sec)]">
                              <span>
                                نفر اضافه ({toFaDigits(o.pricing.extraGuestsCount)} نفر
                                {o.pricing.freeChildrenCount > 0
                                  ? ` · ${toFaDigits(o.pricing.freeChildrenCount)} کودک رایگان`
                                  : ''}
                                )
                              </span>
                              <span className="font-semibold text-[var(--t-text-main)]">
                                {o.pricing.extraGuestCostToman > 0
                                  ? `+ ${formatToman(o.pricing.extraGuestCostToman)} تومان`
                                  : '۰ تومان'}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2 text-[var(--t-text-sec)]">
                              <span>
                                کارمزد مهمان {PLATFORM_LABEL[o.platform]} (
                                {toFaDigits(o.guestFeePct)}٪)
                              </span>
                              <span className="font-semibold text-[var(--t-text-main)]">
                                {o.pricing.guestCommissionToman > 0
                                  ? `+ ${formatToman(o.pricing.guestCommissionToman)} تومان`
                                  : '۰ تومان'}
                              </span>
                            </div>
                            <div className="pt-1 mt-1 border-t border-[var(--t-border-divider)] flex justify-between gap-2 font-extrabold text-[var(--t-text-main)]">
                              <span>جمع واقعی پرداختی</span>
                              <span>{formatToman(o.pricing.realTotalToman)} تومان</span>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 ms-auto">
                        <div className="text-end">
                          <div className="text-sm font-extrabold text-[var(--t-text-main)]">
                            {formatToman(o.pricing.realTotalToman)}{' '}
                            <span className="text-[11px] font-medium text-[var(--t-text-sec)]">
                              تومان
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--t-text-sec)]">
                            نفری {formatMapPrice(o.pricing.perPersonToman)}
                          </div>
                        </div>
                        <a
                          href={buildClickoutUrl(o.clickoutPath)}
                          target="_blank"
                          rel="noreferrer"
                          className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                            isStale
                              ? 'bg-[var(--t-status-caution-bg)] border border-[var(--t-status-caution-text)]/35 text-[var(--t-status-caution-text)] hover:opacity-90'
                              : isBest
                                ? 'bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] text-white'
                                : 'bg-[var(--t-bg-sunken)] border border-[var(--t-border-default)] hover:border-[var(--t-border-strong)] text-[var(--t-text-main)]'
                          }`}
                        >
                          <span>
                            {isStale ? 'استعلام' : o.isSimulatedListing ? 'مشاهده' : 'رزرو'}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Review-backed infrastructure verification */}
            {(reportedPillars.length > 0 || unverifiedPillars.length > 0) && (
              <section className="space-y-3 pt-4 border-t border-[var(--t-border-divider)]">
                <h3 className="text-sm font-extrabold text-[var(--t-text-main)] m-0">
                  بررسی امکانات از نظرات مهمانان
                </h3>

                {reportedPillars.length > 0 && (
                  <div className="divide-y divide-[var(--t-border-divider)]">
                    {reportedPillars.map((p) => {
                      const verdict = villa.claims[p.key];
                      const status: ClaimStatus = verdict?.status ?? 'unverified';
                      const meta = STATUS_META[status];
                      const firstQuote = verdict?.quotes?.[0];

                      return (
                        <div key={p.key} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[var(--t-text-main)] inline-flex items-center gap-1.5">
                              {status === 'verified' ? (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-[var(--t-status-positive-text)] shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ShieldAlert
                                  className="w-3.5 h-3.5 text-[var(--t-status-caution-text)] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{p.title}</span>
                            </span>
                            <span
                              style={{ backgroundColor: meta.bg, color: meta.text }}
                              className="px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0"
                            >
                              {meta.label}
                            </span>
                          </div>

                          {verdict?.summary && (
                            <p className="text-xs text-[var(--t-text-sec)] m-0 leading-relaxed">
                              {verdict.summary}
                            </p>
                          )}

                          {firstQuote && (
                            <blockquote className="m-0 mt-1.5 border-s-2 border-[var(--t-border-default)] ps-3 text-[11px] text-[var(--t-text-main)] leading-relaxed">
                              «{firstQuote.quote}»{' '}
                              <span className="text-[var(--t-text-muted)] tabular-fa">
                                — {PLATFORM_LABEL[firstQuote.platform]}،{' '}
                                {toFaDigits(firstQuote.ageDays)} روز پیش
                              </span>
                            </blockquote>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {unverifiedPillars.length > 0 && (
                  <p className="text-[11px] text-[var(--t-text-muted)] m-0 pt-1">
                    بدون گزارش کافی در نظرات: {unverifiedPillars.map((p) => p.title).join('، ')}.
                  </p>
                )}
              </section>
            )}

            {/* Pre-booking Notes */}
            {villa.homeTruths.length > 0 && (
              <section className="space-y-2.5 pt-4 border-t border-[var(--t-border-divider)]">
                <h3 className="text-sm font-extrabold text-[var(--t-text-main)] m-0">
                  نکات پیش از رزرو
                </h3>
                <ul className="m-0 ps-4 list-disc space-y-1.5 marker:text-[var(--t-text-muted)]">
                  {villa.homeTruths.map((truth) => (
                    <li key={truth} className="text-xs text-[var(--t-text-sec)] leading-relaxed">
                      {truth}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="text-[11px] text-[var(--t-text-muted)] m-0 pt-3 border-t border-[var(--t-border-divider)]">
              موقعیت روی نقشه تقریبی است؛ آدرس دقیق پس از تایید رزرو در سایت مقصد ارسال می‌شود.
            </p>
          </div>

          {/* Mobile Sticky Thumb-Zone CTA Bar */}
          <div className="sm:hidden fixed inset-x-0 bottom-0 z-20 px-4 py-3 bg-[var(--t-bg-fog)]/95 backdrop-blur-md border-t border-[var(--t-border-divider)] flex items-center justify-between gap-3 tabular-fa">
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--t-text-sec)]">
                کمترین قیمت در {PLATFORM_LABEL[villa.winningOffer.platform]}
              </div>
              <div className="text-base font-extrabold text-[var(--t-text-main)] leading-tight">
                {formatToman(villa.winningOffer.pricing.realTotalToman)}{' '}
                <span className="text-[11px] font-medium text-[var(--t-text-sec)]">تومان</span>
              </div>
            </div>
            <a
              href={buildClickoutUrl(villa.winningOffer.clickoutPath)}
              target="_blank"
              rel="noreferrer"
              className="min-h-[44px] px-4 rounded-xl bg-[var(--t-action-red-bg)] active:scale-[0.98] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <span>
                {villa.winningOffer.isStaleRiskOffer
                  ? 'استعلام تقویم'
                  : `رزرو در ${PLATFORM_LABEL[villa.winningOffer.platform]}`}
              </span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
    </dialog>
  );
}
