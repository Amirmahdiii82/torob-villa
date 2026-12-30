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
    expect(work.requireSignal4g).toBe(true);
    expect(work.subregion).toBe('چهارباغ');

    const elderly = parsePersianIntentFallback('ویلای همکف بدون پله مناسب سالمند در کردان');
    expect(elderly.requireNoStairs).toBe(true);
    expect(elderly.subregion).toBe('کردان');
  });

  it('distinguishes raw Toman budgets from million shorthand and ignores meters', () => {
    const rawToman = parsePersianIntentFallback('۶ نفر زیر ۱۸۰۰۰۰۰۰ تومان در سهیلیه');
    expect(rawToman.maxBudgetToman).toBe(18_000_000);

    const metersQuery = parsePersianIntentFallback('ویلا تا ۵ متر فاصله از رودخانه کردان');
    expect(metersQuery.maxBudgetToman).toBeUndefined();
  });
});
