import type { PlatformId } from '@/lib/types';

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

export const PLATFORM_LABEL: Record<PlatformId, string> = {
  jajiga: 'جاجیگا',
  otaghak: 'اتاقک',
  shab: 'شب',
  jabama: 'جاباما',
};

export function formatComplaintWindow(hours: number): string {
  if (hours >= 18) return 'تا ۱۰ صبح فردا';
  if (hours === 1) return 'فقط ۱ ساعت پس از ورود';
  return `تا ${toFaDigits(hours)} ساعت پس از تحویل`;
}
