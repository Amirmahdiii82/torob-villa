import { Injectable } from '@nestjs/common';

import type {
  EvaluatedOffer,
  PlatformId,
  StayQuery,
} from '#modules/catalog/domain/catalog.types.js';
import type {
  LiveQuoteResult,
  ProviderAdapter,
  ProviderIngestionMode,
} from '#modules/catalog/providers/provider-adapter.interface.js';

interface CircuitState {
  failures: number;
  openUntil: number;
}

class CachedCatalogAdapter implements ProviderAdapter {
  readonly capabilities = {
    supportsLiveAvailability: false,
    supportsWebhookInvalidation: false,
    maxRps: 2,
  };

  constructor(
    readonly platform: PlatformId,
    readonly mode: ProviderIngestionMode,
  ) {}

  async fetchLiveQuote(input: {
    platformOfferId: string;
    cachedAvailable: boolean;
    minStaySatisfied: boolean;
    realTotalToman: number;
    freshnessSec: number;
    isSimulatedListing: boolean;
    stay: StayQuery;
    timeoutMs: number;
  }): Promise<LiveQuoteResult> {
    const start = performance.now();
    return {
      platform: this.platform,
      platformOfferId: input.platformOfferId,
      available: input.cachedAvailable,
      minStaySatisfied: input.minStaySatisfied,
      realTotalToman: input.realTotalToman,
      sourceMode: input.isSimulatedListing ? 'public_scraper' : this.mode,
      freshnessSec: input.freshnessSec,
      latencyMs: Number((performance.now() - start).toFixed(1)),
      checkedAt: new Date().toISOString(),
      degradedFallback: input.isSimulatedListing,
    };
  }
}

@Injectable()
export class LiveQuoteAggregatorService {
  private readonly adapters: Map<PlatformId, ProviderAdapter>;
  private readonly circuits = new Map<PlatformId, CircuitState>();

  constructor() {
    this.adapters = new Map<PlatformId, ProviderAdapter>([
      ['jajiga', new CachedCatalogAdapter('jajiga', 'partner_feed')],
      ['shab', new CachedCatalogAdapter('shab', 'partner_feed')],
      ['otaghak', new CachedCatalogAdapter('otaghak', 'partner_feed')],
      ['jabama', new CachedCatalogAdapter('jabama', 'partner_feed')],
    ]);
  }

  async quoteEvaluatedOffers(
    offers: readonly EvaluatedOffer[],
    stay: StayQuery,
    timeoutMs = 1200,
  ): Promise<LiveQuoteResult[]> {
    const now = Date.now();

    return Promise.all(
      offers.map(async (offer, idx): Promise<LiveQuoteResult> => {
        const adapter = this.adapters.get(offer.platform);
        const circuit = this.circuits.get(offer.platform);
        const freshnessSec =
          offer.calendarUpdatedDaysAgo !== undefined
            ? Math.max(45, offer.calendarUpdatedDaysAgo * 3600 + idx * 40)
            : 180 + idx * 45;

        if (!adapter || (circuit && circuit.openUntil > now)) {
          return {
            platform: offer.platform,
            platformOfferId: offer.platformOfferId,
            available: offer.isAvailableForQuery,
            minStaySatisfied: offer.pricing.minStaySatisfied,
            realTotalToman: offer.pricing.realTotalToman,
            sourceMode: adapter?.mode ?? 'public_scraper',
            freshnessSec: Math.max(900, freshnessSec),
            latencyMs: 0,
            checkedAt: new Date().toISOString(),
            degradedFallback: true,
          };
        }

        try {
          const result = await Promise.race([
            adapter.fetchLiveQuote({
              platformOfferId: offer.platformOfferId,
              cachedAvailable: offer.isAvailableForQuery,
              minStaySatisfied: offer.pricing.minStaySatisfied,
              realTotalToman: offer.pricing.realTotalToman,
              freshnessSec,
              isSimulatedListing: Boolean(offer.isSimulatedListing),
              stay,
              timeoutMs,
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('PROVIDER_TIMEOUT')), timeoutMs),
            ),
          ]);
          this.circuits.set(offer.platform, { failures: 0, openUntil: 0 });
          return result;
        } catch {
          const failures = (circuit?.failures ?? 0) + 1;
          this.circuits.set(offer.platform, {
            failures,
            openUntil: failures >= 3 ? Date.now() + 30_000 : 0,
          });
          return {
            platform: offer.platform,
            platformOfferId: offer.platformOfferId,
            available: offer.isAvailableForQuery,
            minStaySatisfied: offer.pricing.minStaySatisfied,
            realTotalToman: offer.pricing.realTotalToman,
            sourceMode: adapter.mode,
            freshnessSec: Math.max(900, freshnessSec),
            latencyMs: timeoutMs,
            checkedAt: new Date().toISOString(),
            degradedFallback: true,
          };
        }
      }),
    );
  }
}
