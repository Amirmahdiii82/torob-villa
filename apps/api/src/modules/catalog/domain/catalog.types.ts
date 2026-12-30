export type PlatformId = 'jajiga' | 'otaghak' | 'jabama' | 'shab';
export type ClaimStatus = 'verified' | 'conflict' | 'contradicted' | 'unverified';
export type SortMode = 'smart' | 'lowest_real' | 'bait_trap';

export interface GeoJsonPolygon {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
}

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

export interface PlatformOfferRecord {
  platform: PlatformId;
  platformOfferId: string;
  rawTitle: string;
  url: string;
  advertisedBaseNightToman: number;
  weekdayNightToman: number;
  weekendNightToman: number;
  multiNightDiscountPct: number;
  baseCapacity: number;
  maxCapacity: number;
  extraGuestFeeToman: number;
  guestFeePct: number;
  complaintWindowHours: number;
  weekendAvailable: boolean;
  obfuscatedLat: number;
  obfuscatedLng: number;
  obfuscationRadiusM: number;
}

export interface CanonicalVillaRecord {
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
  footprintGeoJson: GeoJsonPolygon;
  claims: Record<string, ClaimVerdict>;
  homeTruths: string[];
  offers: PlatformOfferRecord[];
}

export interface StayQuery {
  guests: number;
  nights: number;
  isWeekend: boolean;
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

export interface EvaluatedOffer extends PlatformOfferRecord {
  isAvailableForQuery: boolean;
  pricing: PriceBreakdown;
}

export interface VillaSearchCriteria extends StayQuery {
  maxBudgetToman?: number;
  subregion?: string;
  bbox?: [number, number, number, number];
  sortMode: SortMode;
  requireVerifiedWarmPool: boolean;
  requireAsphaltRoad: boolean;
  requireSignal4g: boolean;
  requireNoStairs: boolean;
}

export interface RankedVilla extends CanonicalVillaRecord {
  evaluatedOffers: EvaluatedOffer[];
  winningOffer: EvaluatedOffer;
  highestOffer: EvaluatedOffer;
  arbitrageSavingToman: number;
  arbitrageSavingPct: number;
  matchScore: number;
  whyRanked: string;
}
