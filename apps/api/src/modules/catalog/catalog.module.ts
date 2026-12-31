import { Module } from '@nestjs/common';

import { CatalogController } from '#modules/catalog/catalog.controller.js';
import { LiveQuoteAggregatorService } from '#modules/catalog/providers/live-quote-aggregator.service.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';

@Module({
  controllers: [CatalogController],
  providers: [CatalogStoreService, LiveQuoteAggregatorService],
  exports: [CatalogStoreService, LiveQuoteAggregatorService],
})
export class CatalogModule {}
