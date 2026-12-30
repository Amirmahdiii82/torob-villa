export interface CompiledSearchIntent {
  rawQuery: string;
  guests: number;
  nights: number;
  isWeekend: boolean;
  maxBudgetToman?: number;
  subregion?: string;
  requireVerifiedWarmPool: boolean;
  requireAsphaltRoad: boolean;
  requireSignal4g: boolean;
  requireNoStairs: boolean;
  compilerSource: 'llm' | 'redis_cache' | 'deterministic_fallback';
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizePersianIntentText(text: string): string {
  return text
    .replace(/[۰-۹]/g, (ch) => String(PERSIAN_DIGITS.indexOf(ch)))
    .replace(/[٠-٩]/g, (ch) => String(ARABIC_DIGITS.indexOf(ch)))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .trim();
}

const SUBREGIONS = ['سهیلیه', 'چهارباغ', 'تهراندشت', 'رامجین', 'کردان'] as const;

function parseBudgetToman(q: string): number | undefined {
  const millionMatch = /(?:زیر|حداکثر|تا|بودجه)\s*(\d+(?:\.\d+)?)\s*(?:میلیون|م(?=\s|$|[،.]))/.exec(
    q,
  );
  if (millionMatch) {
    return Math.round(Number(millionMatch[1]) * 1_000_000);
  }
  const rawTomanMatch = /(?:زیر|حداکثر|تا|بودجه)\s*(\d[\d,]*)\s*(?:تومن|تومان)/.exec(q);
  if (rawTomanMatch) {
    const rawNum = Number(rawTomanMatch[1].replace(/,/g, ''));
    if (Number.isFinite(rawNum) && rawNum > 0) {
      return rawNum < 1_000 ? Math.round(rawNum * 1_000_000) : Math.round(rawNum);
    }
  }
  return undefined;
}

export function parsePersianIntentFallback(rawQuery: string): CompiledSearchIntent {
  const q = normalizePersianIntentText(rawQuery);

  const guestMatch = /(\d{1,2})\s*(?:نفر|مهمان|مسافر)/.exec(q);
  const guests = guestMatch ? Math.min(20, Math.max(1, Number(guestMatch[1]))) : 6;

  const nightsMatch = /(\d{1,2})\s*شب/.exec(q);
  const nights = nightsMatch ? Math.min(14, Math.max(1, Number(nightsMatch[1]))) : 2;

  const isWeekdayExplicit = /وسط\s*هفته|شنبه|یکشنبه|دوشنبه|سه\s*شنبه|چهارشنبه/.test(q);
  const isWeekendExplicit = /پنج\s*شنبه|جمعه|آخر\s*هفته/.test(q);
  const isWeekend = isWeekendExplicit ? true : !isWeekdayExplicit;

  const maxBudgetToman = parseBudgetToman(q);

  const subregion = SUBREGIONS.find((region) => q.includes(region));

  return {
    rawQuery,
    guests,
    nights,
    isWeekend,
    maxBudgetToman,
    subregion,
    requireVerifiedWarmPool: /آبگرم|ابگرم|استخر/.test(q) || !/دورکار|سالمند/.test(q),
    requireAsphaltRoad: /آسفالت|اسفالت|خاکی|جاده/.test(q),
    requireSignal4g: /4g|۴g|اینترنت|آنتن|انتن|دورکار|وای\s*فای|فیبر/i.test(q),
    requireNoStairs: /بدون\s*پله|سالمند|همکف|فلت|ویلچر/.test(q),
    compilerSource: 'deterministic_fallback',
  };
}
