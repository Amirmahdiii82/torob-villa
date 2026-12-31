import { createHash } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { z } from 'zod';

import {
  addDaysIso,
  getTehranTodayIso,
  resolveStayDateWindow,
} from '#modules/catalog/domain/calendar-date.util.js';
import type { StayDayType } from '#modules/catalog/domain/catalog.types.js';
import { extractNonDuplicateEvidenceTerms } from '#modules/catalog/domain/evidence-matcher.js';
import {
  buildDefaultAdvisorNote,
  buildIntentChips,
  normalizePersianIntentText,
  parsePersianIntentFallback,
  type CompiledSearchIntent,
} from '#modules/intent/domain/persian-fallback.parser.js';

export interface LlmIntentOptions {
  apiBaseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export interface IntentCacheLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
}

export class InMemoryIntentCache implements IntentCacheLike {
  private readonly entries = new Map<string, { value: string; expiresAt: number }>();

  constructor(private readonly maxEntries = 256) {}

  async get(key: string): Promise<string | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.entries.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey) this.entries.delete(oldestKey);
    }
    this.entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }
}

export const LLM_INTENT_OPTIONS = Symbol('LLM_INTENT_OPTIONS');
export const INTENT_CACHE = Symbol('INTENT_CACHE');

const VALID_SUBREGIONS = ['کردان', 'سهیلیه', 'چهارباغ', 'تهراندشت', 'رامجین'] as const;
const VALID_AMENITIES = new Set([
  'jacuzzi',
  'billiards',
  'foosball',
  'firepit',
  'pet_friendly',
  'sound_system',
]);

const llmRawSchema = z.object({
  guests: z.number().int().min(1).max(20).nullish(),
  adults: z.number().int().min(1).max(20).nullish(),
  childrenUnder5: z.number().int().min(0).max(10).nullish(),
  nights: z.number().int().min(1).max(14).nullish(),
  isWeekend: z.boolean().nullish(),
  dayType: z.enum(['weekday', 'weekend', 'mixed', 'peak']).nullish(),
  maxBudgetToman: z.number().positive().nullish(),
  budgetIsPerNight: z.boolean().nullish(),
  subregion: z.string().nullish(),
  propertyType: z.enum(['villa', 'cabin', 'duplex', 'garden_villa']).nullish(),
  vibe: z.enum(['party', 'family', 'workation', 'cozy', 'luxury', 'budget']).nullish(),
  amenities: z.array(z.string()).nullish(),
  requireVerifiedWarmPool: z.boolean().nullish(),
  requireAsphaltRoad: z.boolean().nullish(),
  requireSignal4g: z.boolean().nullish(),
  requireNoStairs: z.boolean().nullish(),
  onlyInstantBook: z.boolean().nullish(),
  onlyVerifiedSafe: z.boolean().nullish(),
  minBedrooms: z.number().int().min(1).max(10).nullish(),
  advisorNote: z.string().max(240).nullish(),
});

const SYSTEM_PROMPT = [
  'You are the Persian query understanding engine for TorobVilla (Iranian vacation rental meta-search in Kordan/Alborz).',
  'Return ONLY valid minified JSON with these exact keys:',
  'guests (int 1-20 or null), adults (int 1-20 or null), childrenUnder5 (int 0-10 or null), nights (int 1-14 or null),',
  'isWeekend (bool or null), dayType ("weekday"|"weekend"|"mixed"|"peak" or null),',
  'maxBudgetToman (integer in Toman for TOTAL stay, e.g. 15000000 for "15 میلیون", or null), budgetIsPerNight (bool or null),',
  'subregion ("کردان"|"سهیلیه"|"چهارباغ"|"تهراندشت"|"رامجین" or null),',
  'propertyType ("villa"|"cabin"|"duplex"|"garden_villa" or null),',
  'vibe ("party"|"family"|"workation"|"cozy"|"luxury"|"budget" or null),',
  'amenities (array from: "jacuzzi","billiards","foosball","firepit","pet_friendly","sound_system"),',
  'requireVerifiedWarmPool (bool), requireAsphaltRoad (bool), requireSignal4g (bool), requireNoStairs (bool), onlyInstantBook (bool), onlyVerifiedSafe (bool), minBedrooms (int 1-10 or null),',
  'advisorNote (1 concise natural Persian sentence summarizing what filters were applied).',
  'In Iran, Thursday (پنجشنبه) and Friday (جمعه) are weekend; Saturday-Wednesday are weekdays; holidays/Norooz are peak; Wed-Sat is mixed.',
  'If user specifies a per-night budget ("شبی ۵ میلیون"), multiply by nights for maxBudgetToman or set budgetIsPerNight: true.',
  'Respect Persian negations strictly: "استخر نمی‌خوام" -> requireVerifiedWarmPool:false, "جاده خاکی هم مهم نیست" -> requireAsphaltRoad:false, "اینترنت مهم نیست" -> requireSignal4g:false.',
].join(' ');

function extractJsonObject(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  return start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
}

function normalizeBudget(
  val: number | null | undefined,
  perNight: boolean | null | undefined,
  nights: number,
): number | undefined {
  if (!val || !Number.isFinite(val) || val <= 0) return undefined;
  const toman = val < 1_000 ? Math.round(val * 1_000_000) : Math.round(val);
  return perNight ? toman * Math.max(1, nights) : toman;
}

@Injectable()
export class IntentCompilerService {
  constructor(
    @Optional() @Inject(LLM_INTENT_OPTIONS) private readonly options?: LlmIntentOptions,
    @Optional() @Inject(INTENT_CACHE) private readonly cache?: IntentCacheLike | null,
  ) {}

  async compile(rawQuery: string): Promise<CompiledSearchIntent> {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      return parsePersianIntentFallback('');
    }

    const normalizedForKey = normalizePersianIntentText(trimmed);
    const todayIso = getTehranTodayIso();
    const cacheKey = `torob-villa:intent:v4:${todayIso}:${createHash('sha256').update(normalizedForKey).digest('hex').slice(0, 16)}`;

    if (this.cache) {
      try {
        const hit = await this.cache.get(cacheKey);
        if (hit) {
          const cached = JSON.parse(hit) as CompiledSearchIntent;
          return { ...cached, rawQuery: trimmed, compilerSource: 'redis_cache' };
        }
      } catch {
        // Cache failures never break search compilation.
      }
    }

    const deterministic = parsePersianIntentFallback(trimmed);

    if (this.options?.apiBaseUrl && this.options.apiKey) {
      const llm = await this.tryLlmCompile(trimmed, this.options);
      if (llm) {
        const merged = this.mergeLlmWithDeterministic(trimmed, llm.data, deterministic, llm.model);
        if (this.cache) {
          await this.cache.set(cacheKey, JSON.stringify(merged), 3600).catch(() => undefined);
        }
        return merged;
      }
    }

    if (this.cache) {
      await this.cache.set(cacheKey, JSON.stringify(deterministic), 900).catch(() => undefined);
    }
    return deterministic;
  }

  private mergeLlmWithDeterministic(
    rawQuery: string,
    llm: z.infer<typeof llmRawSchema>,
    det: CompiledSearchIntent,
    modelUsed?: string,
  ): CompiledSearchIntent {
    const normalized = normalizePersianIntentText(rawQuery);
    const validSub = VALID_SUBREGIONS.find((r) => r === llm.subregion) ?? det.subregion;
    const llmAmenities = (llm.amenities ?? []).filter((a) => VALID_AMENITIES.has(a));
    const mergedAmenities = llmAmenities.length > 0 ? llmAmenities : det.amenities;

    // Guard against small free-tier LLMs hallucinating 3 nights on standard Iranian 2-night weekends ("پنجشنبه و جمعه").
    const explicitTwoNightWeekend =
      !/\d+\s*شب|(?:یک|یه|سه|چهار|پنج)\s*شب|چهارشنبه\s*تا\s*شنبه/.test(normalized) &&
      /پنج\s*شنبه\s*(?:و|تا)\s*(?:جمعه|شنبه)|این\s*آخر\s*هفته/.test(normalized);
    const hasExplicitDurationInText =
      /\d+\s*(?:شب|روز)|(?:یک|یه|دو|سه|چهار|پنج|شش|هفت)\s*(?:شب|روز)|\S+\s*تا\s*\S+/.test(
        normalized,
      );
    const nights = explicitTwoNightWeekend
      ? 2
      : hasExplicitDurationInText
        ? (llm.nights ?? det.nights)
        : det.nights;

    // Prefer explicit LLM guest/child breakdown so Persian words ("چهار بزرگسال و دو بچه") are honored.
    const childrenUnder5 = llm.childrenUnder5 ?? det.childrenUnder5;
    let adults: number;
    let guests: number;
    if (llm.adults !== null && llm.adults !== undefined) {
      adults = llm.adults;
      guests = Math.min(20, adults + childrenUnder5);
    } else if (llm.guests !== null && llm.guests !== undefined) {
      guests = llm.guests;
      adults = Math.max(1, guests - childrenUnder5);
    } else {
      adults = det.adults;
      guests = det.guests;
    }

    // Iranian calendar guard: Thursday/Friday are weekend regardless of Western LLM priors.
    const explicitIranWeekend =
      !/آخر\s*هفته\s*نه|نه\s*آخر\s*هفته/.test(normalized) &&
      /پنج\s*شنبه|جمعه|آخر\s*هفته/.test(normalized);
    const explicitIranWeekday =
      /آخر\s*هفته\s*نه|نه\s*آخر\s*هفته|وسط\s*هفته|شنبه|یکشنبه|دوشنبه|سه\s*شنبه|چهارشنبه/.test(
        normalized,
      );
    const explicitPeak = /عید|نوروز|تعطیلات|پیک/.test(normalized);

    let dayType: StayDayType;
    if (explicitPeak || llm.dayType === 'peak') {
      dayType = 'peak';
    } else if (llm.dayType === 'mixed' || det.dayType === 'mixed') {
      dayType = 'mixed';
    } else if (explicitIranWeekend) {
      dayType = 'weekend';
    } else if (explicitIranWeekday) {
      dayType = 'weekday';
    } else if (llm.dayType) {
      dayType = llm.dayType;
    } else if (llm.isWeekend === false) {
      dayType = 'weekday';
    } else {
      dayType = det.dayType;
    }
    const isWeekend = dayType !== 'weekday';

    // Trust LLM boolean directly when explicitly returned (respecting Persian negations!) rather than OR-ing with naive regex.
    const requireVerifiedWarmPool =
      llm.requireVerifiedWarmPool !== null && llm.requireVerifiedWarmPool !== undefined
        ? llm.requireVerifiedWarmPool
        : det.requireVerifiedWarmPool;
    const requireAsphaltRoad =
      llm.requireAsphaltRoad !== null && llm.requireAsphaltRoad !== undefined
        ? llm.requireAsphaltRoad
        : det.requireAsphaltRoad;
    const requireSignal4g =
      llm.requireSignal4g !== null && llm.requireSignal4g !== undefined
        ? llm.requireSignal4g
        : det.requireSignal4g;
    const requireNoStairs =
      llm.requireNoStairs !== null && llm.requireNoStairs !== undefined
        ? llm.requireNoStairs
        : det.requireNoStairs;
    const onlyInstantBook =
      llm.onlyInstantBook !== null && llm.onlyInstantBook !== undefined
        ? llm.onlyInstantBook
        : det.onlyInstantBook;
    const onlyVerifiedSafe =
      llm.onlyVerifiedSafe !== null && llm.onlyVerifiedSafe !== undefined
        ? llm.onlyVerifiedSafe
        : det.onlyVerifiedSafe;
    const minBedrooms = llm.minBedrooms ?? det.minBedrooms;

    const llmBudget = normalizeBudget(llm.maxBudgetToman, llm.budgetIsPerNight, nights);
    const resolvedBase = resolveStayDateWindow({
      guests,
      adults,
      childrenUnder5,
      nights,
      isWeekend,
      dayType,
    });
    const wantsNextWeek = /(?:آخر\s*هفته|هفته)\s*(?:بعد|آینده|دیگه)/.test(normalized);
    const checkIn =
      wantsNextWeek && dayType !== 'peak'
        ? addDaysIso(resolvedBase.checkIn, 7)
        : resolvedBase.checkIn;
    const checkOut = addDaysIso(checkIn, nights);

    const evidenceTerms = extractNonDuplicateEvidenceTerms(normalized, {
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
      maxBudgetToman: llmBudget ?? det.maxBudgetToman,
      subregion: validSub,
      propertyType: llm.propertyType ?? det.propertyType ?? undefined,
      vibe: llm.vibe ?? det.vibe ?? undefined,
      amenities: mergedAmenities,
      evidenceTerms,
      requireVerifiedWarmPool,
      requireAsphaltRoad,
      requireSignal4g,
      requireNoStairs,
      onlyInstantBook,
      onlyVerifiedSafe,
      minBedrooms,
      modelUsed,
      compilerSource: 'llm',
    };

    return {
      ...core,
      detectedChips: buildIntentChips(core),
      advisorNote: buildDefaultAdvisorNote(core),
    };
  }

  private async tryLlmCompile(
    query: string,
    opts: LlmIntentOptions,
  ): Promise<{ data: z.infer<typeof llmRawSchema>; model?: string } | null> {
    try {
      const endpoint = `${opts.apiBaseUrl.replace(/\/$/, '')}/chat/completions`;
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(opts.timeoutMs),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opts.apiKey}`,
          'HTTP-Referer': 'http://localhost:3000',
          'X-Title': 'TorobVilla',
        },
        body: JSON.stringify({
          model: opts.model,
          temperature: 0,
          max_tokens: 450,
          reasoning: { enabled: false },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: query },
          ],
        }),
      });
      if (!response.ok) return null;
      const payload = (await response.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) return null;
      const parsedJson = JSON.parse(extractJsonObject(content));
      const validated = llmRawSchema.safeParse(parsedJson);
      return validated.success ? { data: validated.data, model: payload.model } : null;
    } catch {
      return null;
    }
  }
}
