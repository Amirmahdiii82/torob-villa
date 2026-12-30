import { Module } from '@nestjs/common';

import { CatalogController } from '#modules/catalog/catalog.controller.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';

@Module({
  controllers: [CatalogController],
  providers: [CatalogStoreService],
  exports: [CatalogStoreService],
})
export class CatalogModule {}
