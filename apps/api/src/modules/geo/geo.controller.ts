import { Controller, Get, HttpStatus, Param } from '@nestjs/common';

import { AppHttpException } from '#errors/app-http.exception.js';
import { ErrorCode } from '#errors/error.code.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';
import { buildVillaIntersectionGeoJson } from '#modules/geo/domain/geojson-rfc7946.builder.js';

@Controller('geo')
export class GeoController {
  constructor(private readonly store: CatalogStoreService) {}

  @Get('corridor-layers')
  getCorridorLayers() {
    return {
      crs: 'EPSG:4326',
      metricProjection: 'EPSG:32639',
      corridor: this.store.getOsmCorridorGeoJson(),
    };
  }

  @Get('villas/:publicId/intersection')
  getVillaIntersection(@Param('publicId') publicId: string) {
    const decoded = decodeURIComponent(publicId);
    const villa = this.store.findByPublicId(decoded);
    if (!villa) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.VillaNotFound,
        `Villa '${decoded}' was not found`,
      );
    }

    return buildVillaIntersectionGeoJson({
      publicId: villa.publicId,
      centroidLat: villa.centroidLat,
      centroidLng: villa.centroidLng,
      footprintAreaSqm: villa.footprintAreaSqm,
      uncertaintyReductionPct: villa.uncertaintyReductionPct,
      footprintGeoJson: villa.footprintGeoJson,
      circles: villa.offers.map((o) => ({
        platform: o.platform,
        lat: o.obfuscatedLat,
        lng: o.obfuscatedLng,
        radiusM: o.obfuscationRadiusM,
      })),
    });
  }
}
