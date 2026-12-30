export type PlatformId = 'jajiga' | 'otaghak' | 'jabama' | 'shab';
export type ClaimStatus = 'verified' | 'conflict' | 'contradicted' | 'unverified';
export type SortMode = 'smart' | 'lowest_real' | 'bait_trap';

export interface ClaimQuote {
  quote: string;
  platform: PlatformId;
  ageDays: number;
  stance: number;
}

export interface ClaimVerdict {
  status: ClaimStatus;
  score: number;
  summary: string;
  quotes: ClaimQuote[];
}

export interface PriceBreakdown {
  nightRateToman: number;
  staySubtotalToman: number;
  extraGuestsCount: number;
  extraGuestCostToman: number;
  guestCommissionToman: number;
  realTotalToman: number;
  advertisedTotalToman: number;
  priceShockPct: number;
  torobPayInstallmentToman: number;
}

export interface EvaluatedOffer {
  platform: PlatformId;
  platformOfferId: string;
  rawTitle: string;
  url: string;
  advertisedBaseNightToman: number;
  baseCapacity: number;
  maxCapacity: number;
  extraGuestFeeToman: number;
  guestFeePct: number;
  complaintWindowHours: number;
  weekendAvailable: boolean;
  isAvailableForQuery: boolean;
  obfuscatedLat: number;
  obfuscatedLng: number;
  obfuscationRadiusM: number;
  pricing: PriceBreakdown;
}

export interface RankedVilla {
  publicId: string;
  canonicalTitle: string;
  subregion: string;
  microLocation: string;
  bedrooms: number;
  buildingAreaSqm: number;
  landAreaSqm: number;
  photos: string[];
  bayesianRating: number;
  mergedReviewsCount: number;
  dinoMatchScore: number;
  doubleBookingRisk: boolean;
  centroidLat: number;
  centroidLng: number;
  footprintAreaSqm: number;
  uncertaintyReductionPct: number;
  distanceToFreewayM: number;
  intersectsUnpavedOsmWay: boolean;
  claims: Record<string, ClaimVerdict>;
  homeTruths: string[];
  evaluatedOffers: EvaluatedOffer[];
  winningOffer: EvaluatedOffer;
  highestOffer: EvaluatedOffer;
  arbitrageSavingToman: number;
  arbitrageSavingPct: number;
  matchScore: number;
  whyRanked: string;
}

export interface PipelineSummary {
  generatedAt: string;
  corridor: string;
  crs: { storage: string; metricProjection: string };
  osmSource: string;
  osmWaysCount: number;
  metrics: {
    rawListingsCrawled: number;
    canonicalVillasMerged: number;
    sampleVillasExported: number;
    sampleOffersExported: number;
    entityResolutionPrecision: number;
    entityResolutionRecall: number;
    spatialBlockingReductionPct: number;
  };
}

export interface VillaSearchParams {
  guests: number;
  nights: number;
  isWeekend: boolean;
  maxBudgetToman?: number;
  subregion?: string;
  bbox?: [number, number, number, number];
  sortMode: SortMode;
  requireVerifiedWarmPool: boolean;
  requireAsphaltRoad: boolean;
  requireSignal4g: boolean;
  requireNoStairs: boolean;
}

export interface VillaSearchResponse {
  totalMatched: number;
  pipelineSummary: PipelineSummary;
  villas: RankedVilla[];
}

export interface CompiledIntentResponse {
  rawQuery: string;
  guests: number;
  nights: number;
  isWeekend: boolean;
  maxBudgetToman?: number;
  subregion?: string;
  requireVerifiedWarmPool: boolean;
  requireAsphaltRoad: boolean;
  requireSignal4g: boolean;
  requireNoStairs: boolean;
  compilerSource: 'llm' | 'redis_cache' | 'deterministic_fallback';
}
