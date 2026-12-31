import { Controller, Get, HttpStatus, Param } from '@nestjs/common';

import { AppHttpException } from '#errors/app-http.exception.js';
import { ErrorCode } from '#errors/error.code.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';
import { buildApproximateZoneGeoJson } from '#modules/geo/domain/geojson-rfc7946.builder.js';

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

  @Get('villas/:publicId/approximate-zone')
  getVillaApproximateZone(@Param('publicId') publicId: string) {
    return this.buildZoneResponse(publicId);
  }

  /**
   * Backwards-compatible route that intentionally serves the partner-safe
   * approximate zone rather than exposing narrowed ST_Intersection polygons.
   */
  @Get('villas/:publicId/intersection')
  getVillaIntersection(@Param('publicId') publicId: string) {
    return this.buildZoneResponse(publicId);
  }

  private buildZoneResponse(publicId: string) {
    const villa = this.store.findByPublicId(publicId);
    if (!villa) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.VillaNotFound,
        `Villa '${publicId}' was not found`,
      );
    }

    const maxOfferRadius = Math.max(
      750,
      ...villa.offers.map((o) => o.obfuscationRadiusM || 750),
    );
    return buildApproximateZoneGeoJson({
      publicId: villa.publicId,
      centroidLat: villa.centroidLat,
      centroidLng: villa.centroidLng,
      minRadiusM: Math.min(950, maxOfferRadius),
    });
  }
}
