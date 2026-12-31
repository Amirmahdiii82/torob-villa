'use client';

import { ArrowLeft, Search, ShieldCheck, Star, TrendingDown, Wallet } from 'lucide-react';
import type { FormEvent } from 'react';

import { TorobBrandMark } from '@/components/TorobBrandMark';
import {
  DAY_TYPE_LABEL,
  formatMapPrice,
  formatMillionLabel,
  formatToman,
  PLATFORM_LABEL,
  toFaDigits,
} from '@/lib/format-fa';
import type { PropertyType, RankedVilla, StayDayType, SubregionStat } from '@/lib/types';

interface HomeHeroViewProps {
  queryText: string;
  isCompiling: boolean;
  villas: RankedVilla[];
  subregionStats: SubregionStat[];
  guests: number;
  nights: number;
  dayType: StayDayType;
  jalaliRangeLabel?: string;
  onQueryTextChange: (value: string) => void;
  onSubmitSearch: (e: FormEvent) => void;
  onQuickPrompt: (prompt: string) => void;
  onPickSubregion: (subregion?: string) => void;
  onPickCategory: (category: PropertyType | 'all') => void;
  onOpenDossier: (villa: RankedVilla) => void;
}

const QUICK_PROMPTS: ReadonlyArray<{ title: string; query: string }> = [
  {
    title: 'دورهمی ۶ نفره با استخر آبگرم',
    query: '۶ نفریم پنجشنبه و جمعه سهیلیه، استخر آبگرم واقعی و بیلیارد، زیر ۳۰ میلیون',
  },
  {
    title: 'خانوادگی ۴ بزرگسال + ۲ کودک',
    query: '۴ بزرگسال و ۲ کودک زیر ۵ سال چهارشنبه تا شنبه کردان رزرو فوری',
  },
  {
    title: 'ویلا و کلبه استخردار کردان',
    query: 'کلبه استخردار برای ۴ نفر با بیلیارد در کردان',
  },
  {
    title: 'ویلای اقتصادی وسط هفته',
    query: '۴ نفر وسط هفته چهارباغ با استخر آبگرم زیر ۱۲ میلیون',
  },
  {
    title: 'عمارت ۳ خوابه تهراندشت',
    query: '۶ نفر خانوادگی باغ‌ویلای ۳ خوابه در تهراندشت با استخر آبگرم',
  },
];

const REGION_META: ReadonlyArray<{ name: string; tagline: string }> = [
  { name: 'کردان', tagline: 'کوهسار، برغان و حاشیه رودخانه' },
  { name: 'سهیلیه', tagline: 'زعفرانیه، لشگرآباد و آغچه‌حصار' },
  { name: 'تهراندشت', tagline: 'سعیدآباد، سرخاب و آران' },
  { name: 'چهارباغ', tagline: 'ملک‌آباد، سنقرآباد و باغ‌ویلاها' },
  { name: 'رامجین', tagline: 'باغستان آرام و دسترسی سریع' },
];

export function HomeHeroView({
  queryText,
  isCompiling,
  villas,
  subregionStats,
  guests,
  nights,
  dayType,
  jalaliRangeLabel,
  onQueryTextChange,
  onSubmitSearch,
  onQuickPrompt,
  onPickSubregion,
  onPickCategory,
  onOpenDossier,
}: HomeHeroViewProps) {
  const statsByRegion = new Map(subregionStats.map((s) => [s.subregion, s]));
  const coverByRegion = new Map<string, string>();
  for (const v of villas) {
    if (!coverByRegion.has(v.subregion) && v.photos[0]) {
      coverByRegion.set(v.subregion, v.photos[0]);
    }
  }

  const topArbitrageDeals = [...villas]
    .filter((v) => v.doubleBookingRiskLevel !== 'high' && v.arbitrageSavingToman >= 800_000)
    .sort((a, b) => b.arbitrageSavingToman - a.arbitrageSavingToman)
    .slice(0, 3);

  return (
    <main className="flex-1 px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      {/* Centered Torob Search Hero */}
      <div className="w-full max-w-3xl mx-auto text-center space-y-5">
        <div className="flex flex-col items-center gap-3">
          <TorobBrandMark size="lg" />
          <h1 className="text-xl sm:text-[26px] font-extrabold text-[var(--t-text-main)] m-0">
            مقایسه قیمت واقعی ویلاهای کردان
          </h1>
          <p className="text-sm text-[var(--t-text-sec)] m-0 max-w-xl">
            قیمت نهایی با نفر اضافه و کارمزد، در جاجیگا، شب، اتاقک و جاباما.
          </p>
        </div>

        <form onSubmit={onSubmitSearch} className="w-full pt-1">
          <label htmlFor="home-intent-search" className="sr-only">
            جستجوی ویلا
          </label>
          <div
            style={{ boxShadow: 'var(--t-shadow-md)' }}
            className="flex items-center h-14 sm:h-15 rounded-2xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] focus-within:border-[var(--t-color-brand-red)] focus-within:ring-2 focus-within:ring-[var(--t-color-brand-red)]/15 transition-[border-color,box-shadow] ps-4 pe-2 gap-3"
          >
            <Search className="w-5 h-5 text-[var(--t-text-muted)] shrink-0" aria-hidden="true" />
            <input
              id="home-intent-search"
              name="q"
              type="text"
              aria-label="جستجوی ویلا"
              value={queryText}
              onChange={(e) => onQueryTextChange(e.target.value)}
              placeholder="مثلاً: ۴ بزرگسال و ۲ کودک سهیلیه، استخر آبگرم تا ۱۸ میلیون"
              className="tv-bare-input flex-1 min-w-0 bg-transparent text-base sm:text-[15px] text-[var(--t-text-main)] placeholder:text-[var(--t-text-muted)]"
            />
            <button
              type="submit"
              disabled={isCompiling}
              className="cursor-pointer h-10 sm:h-11 px-5 sm:px-6 rounded-xl bg-[var(--t-action-red-bg)] hover:bg-[var(--t-action-red-bg-hover)] active:scale-[0.97] text-white text-sm font-bold transition-[background-color,transform] duration-150 disabled:opacity-60 shrink-0"
            >
              {isCompiling ? 'تحلیل...' : 'جستجو'}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {QUICK_PROMPTS.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => onQuickPrompt(item.query)}
              className="cursor-pointer h-8 px-3.5 rounded-full bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] hover:border-[var(--t-ink-active-bg)] hover:bg-[var(--t-bg-hover)] active:scale-[0.98] text-xs font-medium text-[var(--t-text-main)] transition-[border-color,background-color,transform] duration-150"
            >
              {item.title}
            </button>
          ))}
        </div>
      </div>

      {/* Visual Destination Cards with Real Villa Photography */}
      <section className="w-full max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[var(--t-text-main)] m-0">
              مناطق کردان
            </h2>
            <p className="text-xs text-[var(--t-text-sec)] m-0 mt-0.5 tabular-fa">
              جمع کل اقامت {jalaliRangeLabel ? `${jalaliRangeLabel} · ` : ''}
              {toFaDigits(nights)} شب {DAY_TYPE_LABEL[dayType]} ({toFaDigits(guests)} نفر، با کارمزد)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onPickSubregion(undefined)}
            className="cursor-pointer h-9 px-3.5 rounded-xl bg-[var(--t-action-red-soft-bg)] text-[var(--t-color-brand-red)] hover:opacity-90 text-xs font-bold flex items-center gap-1.5 transition-opacity shrink-0"
          >
            <span>نمایش همه روی نقشه</span>
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {REGION_META.map((region) => {
            const stat = statsByRegion.get(region.name);
            const cover = coverByRegion.get(region.name);
            return (
              <button
                key={region.name}
                type="button"
                onClick={() => onPickSubregion(region.name)}
                style={{ boxShadow: 'var(--t-shadow-sm)' }}
                className="cursor-pointer group text-start rounded-2xl overflow-hidden bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] hover:border-[var(--t-border-strong)] transition-colors flex flex-col"
              >
                <div className="relative w-full aspect-[16/10] bg-[var(--t-bg-bright)] overflow-hidden">
                  {cover && (
                    <img
                      src={cover}
                      alt={region.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
                  <span className="absolute bottom-2 start-3 text-white text-sm font-extrabold">
                    {region.name}
                  </span>
                  {stat && (
                    <span className="absolute top-2 end-2 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-sm text-white text-[10px] font-bold tabular-fa">
                      {toFaDigits(stat.count)} ویلا
                    </span>
                  )}
                </div>

                <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                  <p className="text-[11px] text-[var(--t-text-sec)] m-0 leading-relaxed">
                    {region.tagline}
                  </p>
                  {stat && (
                    <div className="pt-1.5 border-t border-[var(--t-border-divider)] text-[11px] font-bold text-[var(--t-text-main)] tabular-fa">
                      جمع {toFaDigits(nights)} شب از {formatMillionLabel(stat.minTotalToman)}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live Top Arbitrage Deals Strip (dynamically synchronized with active stay params!) */}
      {topArbitrageDeals.length > 0 && (
        <section className="w-full max-w-6xl mx-auto space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-[var(--t-color-brand-red)]" aria-hidden="true" />
              <h2 className="text-base font-extrabold text-[var(--t-text-main)] m-0">
                بیشترین اختلاف قیمت امروز
              </h2>
            </div>
            <span className="text-xs text-[var(--t-text-sec)] tabular-fa">
              {jalaliRangeLabel ? `${jalaliRangeLabel} · ` : ''}
              {toFaDigits(nights)} شب · {toFaDigits(guests)} نفر
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {topArbitrageDeals.map((v) => (
              <button
                key={v.publicId}
                type="button"
                onClick={() => onOpenDossier(v)}
                style={{ boxShadow: 'var(--t-shadow-sm)' }}
                className="cursor-pointer text-start p-3 rounded-2xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] hover:border-[var(--t-border-strong)] transition-colors flex items-center gap-3 tabular-fa"
              >
                <img
                  src={v.photos[0]}
                  alt={v.canonicalTitle}
                  loading="lazy"
                  className="w-24 h-20 rounded-xl object-cover shrink-0 bg-[var(--t-bg-bright)]"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--t-action-red-soft-bg)] text-[var(--t-action-red-soft-text)] font-bold">
                      {formatMillionLabel(v.arbitrageSavingToman)} ارزان‌تر
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-bold text-[var(--t-commerce-rating-fg)]">
                      <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                      {toFaDigits(v.bayesianRating.toFixed(1).replace('.', '٫'))}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[var(--t-text-main)] truncate">
                    {v.canonicalTitle}
                  </div>
                  <div className="text-[11px] text-[var(--t-text-sec)]">
                    <span className="font-extrabold text-[var(--t-text-main)]">
                      {formatToman(v.winningOffer.pricing.realTotalToman)}
                    </span>{' '}
                    تومان در {PLATFORM_LABEL[v.winningOffer.platform]}{' '}
                    <span className="line-through opacity-75">
                      ({formatMillionLabel(v.highestOffer.pricing.realTotalToman)})
                    </span>
                  </div>
                  <div className="text-[10px] font-semibold text-[var(--t-status-positive-text)]">
                    سهم هر نفر: {formatMapPrice(v.winningOffer.pricing.perPersonToman)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Quick Property Categories + Trust Footer */}
      <section className="w-full max-w-6xl mx-auto pt-6 border-t border-[var(--t-border-divider)] flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[var(--t-text-sec)] me-1">سبک اقامتگاه:</span>
          {(
            [
              ['all', 'همه اقامتگاه‌ها'],
              ['cabin', 'کلبه سوئیسی'],
              ['duplex', 'ویلای دوبلکس'],
              ['garden_villa', 'باغ‌ویلا'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onPickCategory(key)}
              className="cursor-pointer h-8 px-3 rounded-xl bg-[var(--t-bg-fog)] border border-[var(--t-border-default)] hover:border-[var(--t-border-strong)] text-xs font-semibold text-[var(--t-text-main)] transition-colors"
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-[var(--t-text-sec)]">
          <span className="inline-flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-[var(--t-color-brand-red)]" aria-hidden="true" />
            <span>محاسبه نفر اضافه و کارمزد</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck
              className="w-4 h-4 text-[var(--t-status-positive-text)]"
              aria-hidden="true"
            />
            <span>بررسی نظرات مهمانان</span>
          </span>
        </div>
      </section>
    </main>
  );
}
