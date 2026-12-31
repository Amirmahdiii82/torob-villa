import { Controller, Get, HttpStatus, Param, Query, Res } from '@nestjs/common';
import type { ServerResponse } from 'node:http';

import { AppHttpException } from '#errors/app-http.exception.js';
import { ErrorCode } from '#errors/error.code.js';
import { isValidIsoDate } from '#modules/catalog/domain/calendar-date.util.js';
import type { PlatformId } from '#modules/catalog/domain/catalog.types.js';
import { CatalogStoreService } from '#modules/catalog/services/catalog-store.service.js';
import { ClickoutService } from '#modules/clickout/clickout.service.js';

const VALID_PLATFORMS = new Set<PlatformId>(['jajiga', 'otaghak', 'jabama', 'shab']);

function parsePositiveInt(val?: string): number | undefined {
  if (!val) return undefined;
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

@Controller('out')
export class ClickoutController {
  constructor(
    private readonly store: CatalogStoreService,
    private readonly clickout: ClickoutService,
  ) {}

  @Get('stats')
  stats() {
    return this.clickout.getAttributionSummary();
  }

  @Get(':publicId/:platform')
  redirectOut(
    @Param('publicId') publicId: string,
    @Param('platform') platform: string,
    @Query('quotedTotalToman') quotedTotalRaw?: string,
    @Query('adults') adultsRaw?: string,
    @Query('childrenUnder5') childrenRaw?: string,
    @Query('nights') nightsRaw?: string,
    @Query('checkIn') checkInRaw?: string,
    @Query('checkOut') checkOutRaw?: string,
    @Query('mode') mode?: string,
    @Res({ passthrough: true }) res?: ServerResponse,
  ) {
    if (!VALID_PLATFORMS.has(platform as PlatformId)) {
      throw new AppHttpException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.ValidationFailed,
        `Unsupported platform '${platform}'`,
      );
    }

    const villa = this.store.findByPublicId(publicId);
    if (!villa) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.VillaNotFound,
        `Villa '${publicId}' was not found`,
      );
    }

    const offer = villa.offers.find((o) => o.platform === platform);
    if (!offer) {
      throw new AppHttpException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NotFound,
        `Offer for platform '${platform}' on villa '${publicId}' was not found`,
      );
    }

    const event = this.clickout.recordClick({
      villa,
      offer,
      quotedTotalToman: parsePositiveInt(quotedTotalRaw),
      adults: parsePositiveInt(adultsRaw),
      childrenUnder5: parsePositiveInt(childrenRaw),
      nights: parsePositiveInt(nightsRaw),
      checkIn: isValidIsoDate(checkInRaw) ? checkInRaw : undefined,
      checkOut: isValidIsoDate(checkOutRaw) ? checkOutRaw : undefined,
    });

    if (mode === 'json' || !res) {
      return {
        ...event,
        note:
          event.redirectMode === 'partner_search_fallback'
            ? 'این مورد از کاتالوگ شبیه‌سازی بازار است؛ برای جلوگیری از خطای ۴۰۴ به صفحه جستجوی زنده کردان در پلتفرم مقصد هدایت می‌شوید.'
            : 'انتقال مستقیم با پارامتر ردگیری ترب‌ویلا؛ قیمت نهایی در سایت مقصد مجدداً استعلام می‌شود.',
      };
    }

    res.statusCode = HttpStatus.FOUND;
    res.setHeader('Location', event.targetUrl);
    res.setHeader('Cache-Control', 'no-store');
    res.end();
    return undefined;
  }
}
