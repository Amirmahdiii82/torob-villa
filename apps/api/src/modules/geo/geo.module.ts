import { Module } from '@nestjs/common';

import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { GeoController } from '#modules/geo/geo.controller.js';

@Module({
  imports: [CatalogModule],
  controllers: [GeoController],
})
export class GeoModule {}
