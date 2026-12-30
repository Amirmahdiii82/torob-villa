import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';

import { AppHttpException } from '#errors/app-http.exception.js';
import { ErrorCode } from '#errors/error.code.js';
import {
  villaSearchRequestSchema,
  type VillaSearchRequestBody,
} from '#modules/catalog/catalog.schema.js';
import { rankCanonicalVillas } from '#modules/catalog/domain/villa-ranker.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';
import { buildVillaFeatureCollection } from '#modules/geo/domain/geojson-rfc7946.builder.js';
import { ZodValidationPipe } from '#pipes/zod-validation.pipe.js';

@Controller('villas')
export class CatalogController {
  constructor(private readonly store: CatalogStoreService) {}

  @Post('search')
  @HttpCode(HttpStatus.OK)
  search(@Body(new ZodValidationPipe(villaSearchRequestSchema)) body: VillaSearchRequestBody) {
    const villas = rankCanonicalVillas(this.store.getAllVillas(), body);
    const mapFeatures = buildVillaFeatureCollection(
      villas.map((v) => ({
        publicId: v.publicId,
        canonicalTitle: v.canonicalTitle,
        subregion: v.subregion,
        centroidLat: v.centroidLat,
        centroidLng: v.centroidLng,
        winningTotalToman: v.winningOffer.pricing.realTotalToman,
        winningPlatform: v.winningOffer.platform,
        arbitrageSavingPct: v.arbitrageSavingPct,
        doubleBookingRisk: v.doubleBookingRisk,
        matchScore: v.matchScore,
      })),
    );

    return {
      totalMatched: villas.length,
      pipelineSummary: this.store.getPipelineSummary(),
      villas,
      mapFeatures,
    };
  }

  @Get('metrics/pipeline')
  pipelineMetrics() {
    return this.store.getPipelineSummary();
  }

  @Get(':publicId')
  getOne(@Param('publicId') publicId: string) {
    const decoded = decodeURIComponent(publicId);
    const villa = this.store.findByPublicId(decoded);
    if (!villa) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.VillaNotFound,
        `Villa '${decoded}' was not found`,
      );
    }
    return villa;
  }
}
