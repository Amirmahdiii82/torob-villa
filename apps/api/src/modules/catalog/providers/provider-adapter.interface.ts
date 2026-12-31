import type { PlatformId, StayQuery } from '#modules/catalog/domain/catalog.types.js';

export type ProviderIngestionMode = 'public_scraper' | 'partner_feed' | 'partner_live_api';

export interface LiveQuoteResult {
  platform: PlatformId;
  platformOfferId: string;
  available: boolean;
  minStaySatisfied: boolean;
  realTotalToman: number;
  sourceMode: ProviderIngestionMode;
  freshnessSec: number;
  latencyMs: number;
  checkedAt: string;
  degradedFallback: boolean;
}

export interface ProviderCapabilities {
  supportsLiveAvailability: boolean;
  supportsWebhookInvalidation: boolean;
  maxRps: number;
}

export interface ProviderAdapter {
  readonly platform: PlatformId;
  readonly mode: ProviderIngestionMode;
  readonly capabilities: ProviderCapabilities;

  fetchLiveQuote(input: {
    platformOfferId: string;
    cachedAvailable: boolean;
    minStaySatisfied: boolean;
    realTotalToman: number;
    freshnessSec: number;
    isSimulatedListing: boolean;
    stay: StayQuery;
    timeoutMs: number;
  }): Promise<LiveQuoteResult>;
}
