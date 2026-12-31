import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';

import { ProblemDetailsFilter } from '#filters/problem-details.filter.js';
import { ResponseEnvelopeInterceptor } from '#interceptors/response-envelope.interceptor.js';
import { HealthController } from '#modules/app/health.controller.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { ClickoutModule } from '#modules/clickout/clickout.module.js';
import { GeoModule } from '#modules/geo/geo.module.js';
import { IntentModule } from '#modules/intent/intent.module.js';

@Module({
  imports: [CatalogModule, ClickoutModule, GeoModule, IntentModule],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
  ],
})
export class AppModule {}
