import { Module } from '@nestjs/common';

import { loadAppConfig } from '#config/env.config.js';
import { IntentController } from '#modules/intent/intent.controller.js';
import {
  InMemoryIntentCache,
  INTENT_CACHE,
  IntentCompilerService,
  LLM_INTENT_OPTIONS,
} from '#modules/intent/services/intent-compiler.service.js';

@Module({
  controllers: [IntentController],
  providers: [
    {
      provide: LLM_INTENT_OPTIONS,
      useFactory: () => {
        const cfg = loadAppConfig();
        return {
          apiBaseUrl: cfg.LLM_API_BASE_URL,
          apiKey: cfg.LLM_API_KEY,
          model: cfg.LLM_MODEL,
          timeoutMs: cfg.LLM_TIMEOUT_MS,
        };
      },
    },
    {
      provide: INTENT_CACHE,
      useFactory: () => new InMemoryIntentCache(256),
    },
    IntentCompilerService,
  ],
})
export class IntentModule {}
