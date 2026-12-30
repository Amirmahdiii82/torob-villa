import { createHash } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { z } from 'zod';

import {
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

const llmOutputSchema = z.object({
  guests: z.number().int().min(1).max(20),
  nights: z.number().int().min(1).max(14),
  isWeekend: z.boolean(),
  maxBudgetToman: z
    .number()
    .int()
    .positive()
    .nullish()
    .transform((v) => v ?? undefined),
  subregion: z
    .enum(['کردان', 'سهیلیه', 'چهارباغ', 'تهراندشت', 'رامجین'])
    .nullish()
    .transform((v) => v ?? undefined),
  requireVerifiedWarmPool: z.boolean(),
  requireAsphaltRoad: z.boolean(),
  requireSignal4g: z.boolean(),
  requireNoStairs: z.boolean(),
});

function stripJsonCodeFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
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
    const cacheKey = `torob-villa:intent:${createHash('sha256').update(normalizedForKey).digest('hex').slice(0, 16)}`;
    if (this.cache) {
      try {
        const hit = await this.cache.get(cacheKey);
        if (hit) {
          const parsed = llmOutputSchema.safeParse(JSON.parse(hit));
          if (parsed.success) {
            return { ...parsed.data, rawQuery: trimmed, compilerSource: 'redis_cache' };
          }
        }
      } catch {
        // Cache failures never break search compilation.
      }
    }

    if (this.options?.apiBaseUrl && this.options.apiKey) {
      const llmResult = await this.tryLlmCompile(trimmed, this.options);
      if (llmResult) {
        if (this.cache) {
          await this.cache.set(cacheKey, JSON.stringify(llmResult), 3600).catch(() => undefined);
        }
        return { ...llmResult, rawQuery: trimmed, compilerSource: 'llm' };
      }
    }

    const fallback = parsePersianIntentFallback(trimmed);
    if (this.cache) {
      await this.cache.set(cacheKey, JSON.stringify(fallback), 900).catch(() => undefined);
    }
    return fallback;
  }

  private async tryLlmCompile(
    query: string,
    opts: LlmIntentOptions,
  ): Promise<z.infer<typeof llmOutputSchema> | null> {
    try {
      const endpoint = `${opts.apiBaseUrl.replace(/\/$/, '')}/chat/completions`;
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(opts.timeoutMs),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify({
          model: opts.model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'Extract Iranian Kordan villa search intent as strict JSON with keys: guests, nights, isWeekend, maxBudgetToman (optional int), subregion (optional: کردان|سهیلیه|چهارباغ|تهراندشت|رامجین), requireVerifiedWarmPool, requireAsphaltRoad, requireSignal4g, requireNoStairs.',
            },
            { role: 'user', content: query },
          ],
        }),
      });
      if (!response.ok) return null;
      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) return null;
      const validated = llmOutputSchema.safeParse(JSON.parse(stripJsonCodeFence(content)));
      return validated.success ? validated.data : null;
    } catch {
      return null;
    }
  }
}
