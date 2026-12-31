import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';

import type {
  CanonicalVillaRecord,
  PlatformId,
  PlatformOfferRecord,
} from '#modules/catalog/domain/catalog.types.js';

export interface ClickoutEventRecord {
  eventId: string;
  publicId: string;
  platform: PlatformId;
  platformOfferId: string;
  quotedTotalToman?: number;
  adults?: number;
  childrenUnder5?: number;
  nights?: number;
  checkIn?: string;
  checkOut?: string;
  redirectMode: 'direct_offer' | 'partner_search_fallback';
  targetUrl: string;
  clickedAt: string;
}

const PARTNER_KORDAN_SEARCH_URLS: Record<PlatformId, string> = {
  jajiga: 'https://www.jajiga.com/s/kordan',
  otaghak: 'https://www.otaghak.com/city/kordan/',
  shab: 'https://www.shab.ir/search/city/%DA%A9%D8%B1%D8%AF%D8%A7%D9%86?pool=1',
  jabama: 'https://www.jabama.com/city-kordan',
};

const MAX_STORED_EVENTS = 2000;

@Injectable()
export class ClickoutService {
  private readonly events: ClickoutEventRecord[] = [];

  buildOutboundTarget(
    villa: CanonicalVillaRecord,
    offer: PlatformOfferRecord,
    dates?: { checkIn?: string; checkOut?: string },
  ): { targetUrl: string; redirectMode: 'direct_offer' | 'partner_search_fallback' } {
    const isSimulated = Boolean(offer.isSimulatedListing);
    const baseUrl = isSimulated ? PARTNER_KORDAN_SEARCH_URLS[offer.platform] : offer.url;
    const redirectMode = isSimulated ? 'partner_search_fallback' : 'direct_offer';

    try {
      const parsed = new URL(baseUrl);
      if (dates?.checkIn) parsed.searchParams.set('checkIn', dates.checkIn);
      if (dates?.checkOut) parsed.searchParams.set('checkOut', dates.checkOut);
      parsed.searchParams.set('utm_source', 'torob_villa');
      parsed.searchParams.set('utm_medium', 'metasearch');
      parsed.searchParams.set('utm_campaign', 'kordan_compare');
      parsed.searchParams.set('utm_content', villa.publicId);
      return { targetUrl: parsed.toString(), redirectMode };
    } catch {
      return { targetUrl: PARTNER_KORDAN_SEARCH_URLS[offer.platform], redirectMode };
    }
  }

  recordClick(params: {
    villa: CanonicalVillaRecord;
    offer: PlatformOfferRecord;
    quotedTotalToman?: number;
    adults?: number;
    childrenUnder5?: number;
    nights?: number;
    checkIn?: string;
    checkOut?: string;
  }): ClickoutEventRecord {
    const { targetUrl, redirectMode } = this.buildOutboundTarget(params.villa, params.offer, {
      checkIn: params.checkIn,
      checkOut: params.checkOut,
    });
    const event: ClickoutEventRecord = {
      eventId: randomUUID(),
      publicId: params.villa.publicId,
      platform: params.offer.platform,
      platformOfferId: params.offer.platformOfferId,
      quotedTotalToman: params.quotedTotalToman,
      adults: params.adults,
      childrenUnder5: params.childrenUnder5,
      nights: params.nights,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      redirectMode,
      targetUrl,
      clickedAt: new Date().toISOString(),
    };

    if (this.events.length >= MAX_STORED_EVENTS) {
      this.events.shift();
    }
    this.events.push(event);
    return event;
  }

  getAttributionSummary() {
    const byPlatform: Record<PlatformId, number> = {
      jajiga: 0,
      otaghak: 0,
      jabama: 0,
      shab: 0,
    };
    for (const ev of this.events) {
      byPlatform[ev.platform] += 1;
    }

    return {
      totalClickouts: this.events.length,
      byPlatform,
      recentEvents: this.events.slice(-10).reverse(),
    };
  }
}
