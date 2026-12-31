import { addDaysIso, resolveStayDateWindow } from '#modules/catalog/domain/calendar-date.util.js';
import type { PropertyType, StayDayType } from '#modules/catalog/domain/catalog.types.js';
import { extractNonDuplicateEvidenceTerms } from '#modules/catalog/domain/evidence-matcher.js';

export interface IntentChip {
  key: string;
  label: string;
  kind: 'hard' | 'soft' | 'guard';
}

export interface CompiledSearchIntent {
  rawQuery: string;
  guests: number;
  adults: number;
  childrenUnder5: number;
  nights: number;
  isWeekend: boolean;
  dayType: StayDayType;
  checkIn: string;
  checkOut: string;
  maxBudgetToman?: number;
  subregion?: string;
  propertyType?: PropertyType;
  vibe?: string;
  amenities: string[];
  evidenceTerms: string[];
  requireVerifiedWarmPool: boolean;
  requireAsphaltRoad: boolean;
  requireSignal4g: boolean;
  requireNoStairs: boolean;
  onlyInstantBook: boolean;
  onlyVerifiedSafe: boolean;
  minBedrooms?: number;
  detectedChips: IntentChip[];
  advisorNote: string;
  modelUsed?: string;
  compilerSource: 'llm' | 'redis_cache' | 'deterministic_fallback';
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const SUBREGIONS = ['سهیلیه', 'چهارباغ', 'تهراندشت', 'رامجین', 'کردان'] as const;

const AMENITY_RULES: ReadonlyArray<{ id: string; label: string; pattern: RegExp }> = [
  { id: 'jacuzzi', label: 'جکوزی', pattern: /جکوزی|جاکوزی/ },
  { id: 'billiards', label: 'بیلیارد', pattern: /بیلیارد|اسنوکر/ },
  { id: 'foosball', label: 'فوتبالدستی', pattern: /فوتبال\s*دستی/ },
  { id: 'firepit', label: 'آتشدان', pattern: /آتشدان|اتشدان|آتشکده|اتشکده/ },
  { id: 'pet_friendly', label: 'حیوان خانگی مجاز', pattern: /حیوان\s*خانگی|سگ|پت/ },
  { id: 'sound_system', label: 'سیستم صوتی', pattern: /سیستم\s*صوتی|باند|موزیک|تولد|پارتی/ },
];

export const AMENITY_LABELS_FA: Record<string, string> = Object.fromEntries(
  AMENITY_RULES.map((r) => [r.id, r.label]),
);

const VIBE_LABELS_FA: Record<string, string> = {
  party: 'دورهمی و جشن',
  family: 'خانوادگی',
  workation: 'دورکاری',
  cozy: 'دنج و آرام',
  luxury: 'لوکس',
  budget: 'اقتصادی',
};

const PROPERTY_LABELS_FA: Record<PropertyType, string> = {
  villa: 'ویلا',
  cabin: 'کلبه سوئیسی/چوبی',
  duplex: 'ویلای دوبلکس',
  garden_villa: 'باغ‌ویلا',
};

const DAY_TYPE_LABELS_FA: Record<StayDayType, string> = {
  weekend: 'آخر هفته',
  weekday: 'وسط هفته',
  mixed: 'ترکیبی (وسط+آخر هفته)',
  peak: 'ایام پیک / تعطیلات',
};

export function normalizePersianIntentText(text: string): string {
  return text
    .replace(/[۰-۹]/g, (ch) => String(PERSIAN_DIGITS.indexOf(ch)))
    .replace(/[٠-٩]/g, (ch) => String(ARABIC_DIGITS.indexOf(ch)))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .trim();
}

function toTomanAmount(rawNum: number): number | undefined {
  if (!Number.isFinite(rawNum) || rawNum <= 0) return undefined;
  return rawNum < 1_000 ? Math.round(rawNum * 1_000_000) : Math.round(rawNum);
}

function parseBudgetToman(q: string, nights: number): number | undefined {
  // Detect explicit per-night budget first ("شبی ۵ میلیون", "هر شب نهایت ۶ تومن") and scale to total stay.
  const perNightMatch =
    /(?:شبی|هر\s*شب)\s*(?:زیر|حداکثر|تا|نهایت|نهایتا)?\s*(\d+(?:\.\d+)?)\s*(?:میلیون|تومن|تومان|م(?=\s|$|[،.]))/.exec(
      q,
    );
  if (perNightMatch) {
    const perNight = toTomanAmount(Number(perNightMatch[1]));
    if (perNight) return perNight * Math.max(1, nights);
  }

  const millionPatterns = [
    /(?:زیر|حداکثر|تا|بودجه|نهایت|نهایتا|سقف)\s*(\d+(?:\.\d+)?)\s*(?:میلیون|تومن|تومان|م(?=\s|$|[،.]))/,
    /بیشتر\s*از\s*(\d+(?:\.\d+)?)\s*(?:میلیون|تومن|تومان|م)?\s*(?:نشه|نشود|نباشد)/,
  ];
  for (const re of millionPatterns) {
    const m = re.exec(q);
    if (!m) continue;
    const val = toTomanAmount(Number(m[1]));
    if (val) return val;
  }
  const rawTomanMatch = /(?:زیر|حداکثر|تا|بودجه)\s*(\d[\d,]*)\s*(?:تومن|تومان)/.exec(q);
  if (rawTomanMatch) {
    const val = toTomanAmount(Number(rawTomanMatch[1].replace(/,/g, '')));
    if (val) return val;
  }
  return undefined;
}

export function buildIntentChips(
  intent: Omit<CompiledSearchIntent, 'detectedChips' | 'advisorNote'>,
): IntentChip[] {
  const guestLabel =
    intent.childrenUnder5 > 0
      ? `${intent.adults} بزرگسال + ${intent.childrenUnder5} کودک`
      : `${intent.guests} نفر`;

  const chips: IntentChip[] = [
    { key: 'guests', label: guestLabel, kind: 'hard' },
    {
      key: 'stay',
      label: `${intent.nights} شب ${DAY_TYPE_LABELS_FA[intent.dayType]}`,
      kind: 'hard',
    },
  ];
  if (intent.subregion) {
    chips.push({ key: 'subregion', label: intent.subregion, kind: 'hard' });
  }
  if (intent.maxBudgetToman) {
    const m = (intent.maxBudgetToman / 1_000_000).toFixed(
      intent.maxBudgetToman % 1_000_000 === 0 ? 0 : 1,
    );
    chips.push({ key: 'maxBudgetToman', label: `سقف ${m} میلیون`, kind: 'hard' });
  }
  if (intent.onlyInstantBook) {
    chips.push({ key: 'onlyInstantBook', label: 'فقط رزرو فوری', kind: 'hard' });
  }
  if (intent.onlyVerifiedSafe) {
    chips.push({ key: 'onlyVerifiedSafe', label: 'بدون ریسک تقویم', kind: 'hard' });
  }
  if (intent.minBedrooms) {
    chips.push({ key: 'minBedrooms', label: `حداقل ${intent.minBedrooms} خواب`, kind: 'hard' });
  }
  if (intent.propertyType) {
    chips.push({
      key: 'propertyType',
      label: PROPERTY_LABELS_FA[intent.propertyType],
      kind: 'soft',
    });
  }
  if (intent.vibe && VIBE_LABELS_FA[intent.vibe]) {
    chips.push({ key: 'vibe', label: VIBE_LABELS_FA[intent.vibe], kind: 'soft' });
  }
  if (intent.requireVerifiedWarmPool) {
    chips.push({ key: 'requireVerifiedWarmPool', label: 'استخر آبگرم تاییدشده', kind: 'guard' });
  }
  if (intent.requireAsphaltRoad) {
    chips.push({ key: 'requireAsphaltRoad', label: 'مسیر آسفالت', kind: 'guard' });
  }
  if (intent.requireSignal4g) {
    chips.push({ key: 'requireSignal4g', label: 'اینترنت ۴G پایدار', kind: 'guard' });
  }
  if (intent.requireNoStairs) {
    chips.push({ key: 'requireNoStairs', label: 'همکف بدون پله', kind: 'guard' });
  }
  for (const a of intent.amenities) {
    if (AMENITY_LABELS_FA[a]) {
      chips.push({ key: `amenity:${a}`, label: AMENITY_LABELS_FA[a], kind: 'soft' });
    }
  }
  for (const term of intent.evidenceTerms) {
    chips.push({ key: `evidence:${term}`, label: `شاهد نظر: ${term}`, kind: 'guard' });
  }
  return chips;
}

export function buildDefaultAdvisorNote(
  intent: Omit<CompiledSearchIntent, 'detectedChips' | 'advisorNote'>,
): string {
  const guestPart =
    intent.childrenUnder5 > 0
      ? `${intent.adults} بزرگسال و ${intent.childrenUnder5} کودک زیر ۵ سال`
      : `${intent.guests} نفر`;
  const parts = [
    `جستجو برای ${guestPart} (${intent.nights} شب ${DAY_TYPE_LABELS_FA[intent.dayType]})`,
  ];
  if (intent.subregion) parts.push(`در محدوده ${intent.subregion}`);
  if (intent.maxBudgetToman) {
    const m = (intent.maxBudgetToman / 1_000_000).toFixed(
      intent.maxBudgetToman % 1_000_000 === 0 ? 0 : 1,
    );
    parts.push(`با سقف بودجه کل ${m} میلیون تومان`);
  }
  return `${parts.join(' ')} تنظیم شد؛ قیمت تمام‌شده در ۴ سایت به‌صورت هم‌زمان مقایسه می‌شود.`;
}

export function parsePersianIntentFallback(rawQuery: string): CompiledSearchIntent {
  const q = normalizePersianIntentText(rawQuery);

  const childMatch = /(\d{1,2})\s*(?:تا\s*)?(?:کودک|بچه|بچه‌|خردسال)/.exec(q);
  const childrenUnder5 = childMatch ? Math.min(10, Math.max(0, Number(childMatch[1]))) : 0;

  const adultExplicitMatch = /(\d{1,2})\s*(?:تا\s*)?(?:بزرگسال)/.exec(q);
  const guestMatch = /(\d{1,2})\s*(?:نفر|مهمان|مسافر)/.exec(q);

  let adults: number;
  let guests: number;
  if (adultExplicitMatch) {
    adults = Math.min(20, Math.max(1, Number(adultExplicitMatch[1])));
    guests = Math.min(20, adults + childrenUnder5);
  } else if (guestMatch) {
    const n = Math.min(20, Math.max(1, Number(guestMatch[1])));
    if (childrenUnder5 > 0 && /با\s*\d{1,2}\s*(?:تا\s*)?(?:کودک|بچه|خردسال)/.test(q)) {
      adults = n;
      guests = Math.min(20, adults + childrenUnder5);
    } else {
      guests = n;
      adults = Math.max(1, guests - childrenUnder5);
    }
  } else {
    adults = 4;
    guests = Math.min(20, adults + childrenUnder5);
  }

  const nightsDigitMatch = /(\d{1,2})\s*شب/.exec(q);
  const nightsWordMap: ReadonlyArray<[RegExp, number]> = [
    [/(?:یک|یه)\s*شب/, 1],
    [/دو\s*شب/, 2],
    [/سه\s*شب/, 3],
    [/چهار\s*شب/, 4],
    [/پنج\s*شب/, 5],
  ];
  const matchedWordNights = nightsWordMap.find(([re]) => re.test(q))?.[1];
  const spanThreeNights = /چهارشنبه\s*تا\s*شنبه|پنج\s*شنبه\s*تا\s*یکشنبه/.test(q);
  const spanTwoNights = /پنج\s*شنبه\s*(?:و|تا)\s*(?:جمعه|شنبه)|چهارشنبه\s*تا\s*جمعه/.test(q);

  const nights = nightsDigitMatch
    ? Math.min(14, Math.max(1, Number(nightsDigitMatch[1])))
    : (matchedWordNights ?? (spanThreeNights ? 3 : spanTwoNights ? 2 : 2));

  const negWeekend = /آخر\s*هفته\s*نه|نه\s*آخر\s*هفته/.test(q);
  const isPeak = /عید|نوروز|تعطیلات|پیک/.test(q);
  const isMixed =
    /چهارشنبه\s*تا\s*(?:جمعه|شنبه)|ترکیبی/.test(q) ||
    (!negWeekend && /پنج\s*شنبه|جمعه|آخر\s*هفته/.test(q) && nights >= 3);
  const isWeekdayExplicit =
    negWeekend || /وسط\s*هفته|شنبه|یکشنبه|دوشنبه|سه\s*شنبه|چهارشنبه/.test(q);
  const isWeekendExplicit = !negWeekend && /پنج\s*شنبه|جمعه|آخر\s*هفته/.test(q);

  let dayType: StayDayType;
  if (isPeak) dayType = 'peak';
  else if (isMixed) dayType = 'mixed';
  else if (isWeekendExplicit) dayType = 'weekend';
  else if (isWeekdayExplicit) dayType = 'weekday';
  else dayType = 'weekend';

  const isWeekend = dayType !== 'weekday';

  const baseDates = resolveStayDateWindow({
    guests,
    adults,
    childrenUnder5,
    nights,
    isWeekend,
    dayType,
  });
  const wantsNextWeek = /(?:آخر\s*هفته|هفته)\s*(?:بعد|آینده|دیگه)/.test(q);
  const checkIn =
    wantsNextWeek && dayType !== 'peak' ? addDaysIso(baseDates.checkIn, 7) : baseDates.checkIn;
  const checkOut = addDaysIso(checkIn, nights);

  const maxBudgetToman = parseBudgetToman(q, nights);
  const subregion = SUBREGIONS.find((region) => q.includes(region));

  let propertyType: PropertyType | undefined;
  if (/کلبه|سوئیسی|چوبی/.test(q)) propertyType = 'cabin';
  else if (/دوبلکس/.test(q)) propertyType = 'duplex';
  else if (/باغ\s*ویلا/.test(q)) propertyType = 'garden_villa';

  let vibe: string | undefined;
  if (/تولد|پارتی|دورهمی|مهمونی/.test(q)) vibe = 'party';
  else if (/دورکار|کار|جلسه/.test(q)) vibe = 'workation';
  else if (/ارزون|ارزان|اقتصادی|به\s*صرفه/.test(q)) vibe = 'budget';
  else if (/لوکس|لاکچری|vip/i.test(q)) vibe = 'luxury';
  else if (/دنج|آرام|آروم|خلوت/.test(q)) vibe = 'cozy';
  else if (/خانواد|سالمند/.test(q)) vibe = 'family';

  const amenities = AMENITY_RULES.filter((r) => r.pattern.test(q)).map((r) => r.id);

  // Negation-aware guard detection: never trigger a guard if user explicitly says they don't care/want it.
  const negPool =
    /(?:استخر|آبگرم|ابگرم)\s*(?:نمی[\s\u200c]?خوام|نمی[\s\u200c]?خواهم|نداشت|نداشته|مهم\s*نیست|لازم\s*نیست|آب\s*سرد)/.test(
      q,
    );
  const negRoad =
    /(?:جاده\s*خاکی|خاکی|آسفالت|اسفالت)\s*(?:هم\s*)?(?:مهم\s*نیست|اشکال\s*نداره|مشکلی\s*نیست|نباشه\s*هم)/.test(
      q,
    );
  const negSignal =
    /(?:اینترنت|آنتن|انتن|4g|۴g|وای\s*فای)\s*(?:هم\s*)?(?:مهم\s*نیست|نمی[\s\u200c]?خوام|لازم\s*نیست)/i.test(
      q,
    );
  const negStairs = /پله\s*(?:هم\s*)?(?:مهم\s*نیست|اشکال\s*نداره|داشته\s*باشه\s*مشکلی\s*نیست)/.test(
    q,
  );

  const requireVerifiedWarmPool = !negPool && /آبگرم|ابگرم|استخر/.test(q);
  const requireAsphaltRoad =
    !negRoad && /(?:آسفالت|اسفالت|بدون\s*خاکی|خاکی\s*نباش|خاکی\s*نداش)/.test(q);
  const requireSignal4g = !negSignal && /4g|۴g|اینترنت|آنتن|انتن|دورکار|وای\s*فای|فیبر/i.test(q);
  const requireNoStairs = !negStairs && /بدون\s*پله|پله\s*نداش|سالمند|همکف|فلت|ویلچر/.test(q);
  const onlyInstantBook = /رزرو\s*(?:فوری|آنی)|بدون\s*تایید\s*میزبان/.test(q);
  const onlyVerifiedSafe = /بدون\s*ریسک|کم[\s\u200c]?ریسک|ریسک\s*نداش|مطمئن\s*باش/.test(q);

  const bedroomMatch = /(?:حداقل\s*)?(\d{1,2})\s*(?:اتاق\s*)?خواب(?:ه)?/.exec(q);
  const minBedrooms = bedroomMatch ? Math.min(10, Math.max(1, Number(bedroomMatch[1]))) : undefined;

  const evidenceTerms = extractNonDuplicateEvidenceTerms(q, {
    requireVerifiedWarmPool,
    requireAsphaltRoad,
    requireSignal4g,
    requireNoStairs,
  });

  const core: Omit<CompiledSearchIntent, 'detectedChips' | 'advisorNote'> = {
    rawQuery,
    guests,
    adults,
    childrenUnder5,
    nights,
    isWeekend,
    dayType,
    checkIn,
    checkOut,
    maxBudgetToman,
    subregion,
    propertyType,
    vibe,
    amenities,
    evidenceTerms,
    requireVerifiedWarmPool,
    requireAsphaltRoad,
    requireSignal4g,
    requireNoStairs,
    onlyInstantBook,
    onlyVerifiedSafe,
    minBedrooms,
    compilerSource: 'deterministic_fallback',
  };

  return {
    ...core,
    detectedChips: buildIntentChips(core),
    advisorNote: buildDefaultAdvisorNote(core),
  };
}
