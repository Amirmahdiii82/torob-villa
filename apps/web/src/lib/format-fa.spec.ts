import { describe, expect, it } from 'vitest';

import {
  formatComplaintWindow,
  formatMapPrice,
  formatShortMillion,
  formatToman,
  toFaDigits,
} from './format-fa';

describe('format-fa helpers', () => {
  it('converts digits to Persian numerals and formats Toman cleanly', () => {
    expect(toFaDigits('17.02')).toBe('۱۷.۰۲');
    expect(formatToman(17_010_000)).toBe('۱۷,۰۱۰,۰۰۰');
    expect(formatShortMillion(17_010_000)).toBe('۱۷.۰۱م');
    expect(formatMapPrice(19_980_000)).toBe('۲۰ م');
    expect(formatMapPrice(13_616_000)).toBe('۱۳٫۶ م');
  });

  it('formats platform complaint windows accurately', () => {
    expect(formatComplaintWindow(20)).toBe('تا ۱۰ صبح فردا');
    expect(formatComplaintWindow(1)).toBe('فقط ۱ ساعت پس از ورود');
    expect(formatComplaintWindow(2)).toBe('تا ۲ ساعت پس از تحویل');
  });
});
