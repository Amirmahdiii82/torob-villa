import { describe, expect, it } from 'vitest';

import { IntentCompilerService } from '#modules/intent/services/intent-compiler.service.js';

describe('IntentCompilerService', () => {
  it('falls back cleanly to deterministic Persian parser when LLM call times out or fails', async () => {
    const service = new IntentCompilerService(
      {
        apiBaseUrl: 'http://127.0.0.1:9',
        apiKey: 'test-key',
        model: 'gemini-2.5-flash',
        timeoutMs: 120,
      },
      null,
    );

    const compiled = await service.compile('۵ نفر پنجشنبه کردان زیر ۱۷ میلیون بدون پله');

    expect(compiled.guests).toBe(5);
    expect(compiled.isWeekend).toBe(true);
    expect(compiled.maxBudgetToman).toBe(17_000_000);
    expect(compiled.requireNoStairs).toBe(true);
    expect(compiled.compilerSource).toBe('deterministic_fallback');
  });
});
