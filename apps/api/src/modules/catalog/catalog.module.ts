import { Module } from '@nestjs/common';

import { CatalogController } from '#modules/catalog/catalog.controller.js';
import { LiveQuoteAggregatorService } from '#modules/catalog/providers/live-quote-aggregator.service.js';
import { CatalogCalendarService } from '#modules/catalog/services/catalog-calendar.service.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';

@Module({
  controllers: [CatalogController],
  providers: [CatalogStoreService, LiveQuoteAggregatorService, CatalogCalendarService],
  exports: [CatalogStoreService, LiveQuoteAggregatorService, CatalogCalendarService],
})
export class CatalogModule {}
