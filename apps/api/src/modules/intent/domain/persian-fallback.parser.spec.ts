import { describe, expect, it } from 'vitest';

import { parsePersianIntentFallback } from '#modules/intent/domain/persian-fallback.parser.js';

describe('parsePersianIntentFallback', () => {
  it('extracts guests, weekend timing, budget, subregion, and infrastructure constraints from colloquial Persian', () => {
    const intent = parsePersianIntentFallback(
      '۶ نفریم، پنجشنبه و جمعه سهیلیه، کل هزینه زیر ۱۸ میلیون، استخر آبگرم واقعی و مسیر آسفالت بدون خاکی',
    );

    expect(intent.guests).toBe(6);
    expect(intent.isWeekend).toBe(true);
    expect(intent.maxBudgetToman).toBe(18_000_000);
    expect(intent.subregion).toBe('سهیلیه');
    expect(intent.requireVerifiedWarmPool).toBe(true);
    expect(intent.requireAsphaltRoad).toBe(true);
    expect(intent.compilerSource).toBe('deterministic_fallback');
  });

  it('detects weekday workation and elderly no-stairs intents accurately', () => {
    const work = parsePersianIntentFallback(
      '۳ نفر وسط هفته برای دورکاری با اینترنت 4G پایدار در چهارباغ',
    );
    expect(work.guests).toBe(3);
    expect(work.isWeekend).toBe(false);
    expect(work.dayType).toBe('weekday');
    expect(work.requireSignal4g).toBe(true);
    expect(work.subregion).toBe('چهارباغ');

    const elderly = parsePersianIntentFallback('ویلای همکف بدون پله مناسب سالمند در کردان');
    expect(elderly.requireNoStairs).toBe(true);
    expect(elderly.subregion).toBe('کردان');
  });

  it('scales per-night budgets by stay nights and distinguishes raw Toman budgets from meters', () => {
    const perNight = parsePersianIntentFallback('۴ نفر برای ۳ شب شبی ۵ میلیون در کردان');
    expect(perNight.nights).toBe(3);
    expect(perNight.maxBudgetToman).toBe(15_000_000);

    const rawToman = parsePersianIntentFallback('۶ نفر زیر ۱۸۰۰۰۰۰۰ تومان در سهیلیه');
    expect(rawToman.maxBudgetToman).toBe(18_000_000);

    const metersQuery = parsePersianIntentFallback('ویلا تا ۵ متر فاصله از رودخانه کردان');
    expect(metersQuery.maxBudgetToman).toBeUndefined();
  });

  it('extracts children under 5, peak/mixed day types, instant book, and handles Persian negations cleanly', () => {
    const family = parsePersianIntentFallback(
      '۴ بزرگسال و ۲ کودک زیر ۵ سال چهارشنبه تا شنبه رزرو فوری کردان',
    );
    expect(family.adults).toBe(4);
    expect(family.childrenUnder5).toBe(2);
    expect(family.guests).toBe(6);
    expect(family.dayType).toBe('mixed');
    expect(family.onlyInstantBook).toBe(true);

    const safeThreeBed = parsePersianIntentFallback(
      '۶ نفر خانوادگی، ویلای ۳ خوابه بدون ریسک با استخر آبگرم در تهراندشت',
    );
    expect(safeThreeBed.minBedrooms).toBe(3);
    expect(safeThreeBed.onlyVerifiedSafe).toBe(true);
    expect(safeThreeBed.subregion).toBe('تهراندشت');

    const negated = parsePersianIntentFallback(
      'یه کلبه دنج برای ۲ نفر آخر هفته نه، استخر آبگرم نمی‌خوام، جاده خاکی هم مهم نیست، اینترنت مهم نیست',
    );
    expect(negated.guests).toBe(2);
    expect(negated.isWeekend).toBe(false);
    expect(negated.propertyType).toBe('cabin');
    expect(negated.requireVerifiedWarmPool).toBe(false);
    expect(negated.requireAsphaltRoad).toBe(false);
    expect(negated.requireSignal4g).toBe(false);

    const party = parsePersianIntentFallback(
      '۸ نفریم پنجشنبه سهیلیه، بیلیارد و جکوزی داشته باشه، بیشتر از ۱۵ تومن نشه',
    );
    expect(party.maxBudgetToman).toBe(15_000_000);
    expect(party.amenities).toContain('billiards');
    expect(party.amenities).toContain('jacuzzi');
  });
});
