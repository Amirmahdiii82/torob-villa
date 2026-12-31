import type { CancellationTier, PlatformId, PropertyType, StayDayType } from '@/lib/types';

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toFaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)] ?? d);
}

export function formatToman(amount: number): string {
  return toFaDigits(Math.round(amount).toLocaleString('en-US'));
}

export function formatShortMillion(amount: number): string {
  return `${toFaDigits((amount / 1_000_000).toFixed(2))}م`;
}

/**
 * Compact, human-readable Persian price for map pins & seller chips.
 * Rounds to the nearest 100k Toman and uses the Persian decimal separator (٫):
 * 19,980,000 -> "۲۰ م" | 13,616,000 -> "۱۳٫۶ م"
 */
export function formatMapPrice(amount: number): string {
  const rounded = Math.round(amount / 100_000) / 10;
  const formatted = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', '٫');
  return `${toFaDigits(formatted)} م`;
}

export function formatMillionLabel(amount: number): string {
  const rounded = Math.round(amount / 100_000) / 10;
  const formatted = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', '٫');
  return `${toFaDigits(formatted)} میلیون`;
}

export const PLATFORM_LABEL: Record<PlatformId, string> = {
  jajiga: 'جاجیگا',
  otaghak: 'اتاقک',
  shab: 'شب',
  jabama: 'جاباما',
};

export const PLATFORM_DOT_COLOR: Record<PlatformId, string> = {
  jajiga: '#f59e0b',
  shab: '#10b981',
  otaghak: '#ef4444',
  jabama: '#6366f1',
};

export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  villa: 'ویلا',
  cabin: 'کلبه سوئیسی',
  duplex: 'دوبلکس',
  garden_villa: 'باغ‌ویلا',
};

export const DAY_TYPE_LABEL: Record<StayDayType, string> = {
  weekend: 'آخر هفته',
  weekday: 'وسط هفته',
  mixed: 'ترکیبی',
  peak: 'پیک / تعطیلات',
};

export const CANCELLATION_LABEL: Record<CancellationTier, string> = {
  flexible: 'کنسلی آسان',
  moderate: 'کنسلی متعادل',
  strict: 'کنسلی سخت‌گیرانه',
};

export const AMENITY_LABEL: Record<string, string> = {
  warm_pool: 'استخر آبگرم',
  jacuzzi: 'جکوزی',
  billiards: 'بیلیارد',
  foosball: 'فوتبالدستی',
  firepit: 'آتشدان',
  pet_friendly: 'حیوان خانگی مجاز',
  sound_system: 'سیستم صوتی',
  wifi_4g: 'اینترنت ۴G',
  barbecue: 'باربیکیو',
};

export function formatComplaintWindow(hours: number): string {
  if (hours >= 18) return 'تا ۱۰ صبح فردا';
  if (hours === 1) return 'فقط ۱ ساعت پس از ورود';
  return `تا ${toFaDigits(hours)} ساعت پس از تحویل`;
}

export function formatFreshnessLabel(freshnessSec: number): string {
  if (freshnessSec < 120) return 'لحظاتی پیش';
  const mins = Math.round(freshnessSec / 60);
  if (mins < 60) return `${toFaDigits(mins)} دقیقه پیش`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${toFaDigits(hours)} ساعت پیش`;
  const days = Math.round(hours / 24);
  return `${toFaDigits(days)} روز پیش`;
}
