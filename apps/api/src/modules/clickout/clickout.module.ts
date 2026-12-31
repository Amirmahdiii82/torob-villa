import { Module } from '@nestjs/common';

import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { ClickoutController } from '#modules/clickout/clickout.controller.js';
import { ClickoutService } from '#modules/clickout/clickout.service.js';

@Module({
  imports: [CatalogModule],
  controllers: [ClickoutController],
  providers: [ClickoutService],
  exports: [ClickoutService],
})
export class ClickoutModule {}
