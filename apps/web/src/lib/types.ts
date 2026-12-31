export type PlatformId = 'jajiga' | 'otaghak' | 'jabama' | 'shab';
export type ClaimStatus = 'verified' | 'conflict' | 'contradicted' | 'unverified';
export type SortMode = 'smart' | 'lowest_real' | 'bait_trap';
export type PropertyType = 'villa' | 'cabin' | 'duplex' | 'garden_villa';
export type StayDayType = 'weekday' | 'weekend' | 'mixed' | 'peak';
export type CancellationTier = 'flexible' | 'moderate' | 'strict';
export type DoubleBookingRiskLevel = 'none' | 'watch' | 'high';
export type DataOrigin = 'verified_live_match' | 'market_calibrated_sample';
export type CalendarDayKind = 'weekday' | 'weekend' | 'peak';
export type CalendarPriceTier = 'cheap' | 'mid' | 'peak' | 'neutral';
export type FlexibleDatePattern = 'any' | 'weekday' | 'weekend';

export interface CalendarDayPrice {
  date: string;
  dayKind: CalendarDayKind;
  minNightAllInToman: number | null;
  availableCount: number;
  tier: CalendarPriceTier;
  hasLastMinuteDeal: boolean;
}

export interface FlexibleWindowOption {
  checkIn: string;
  checkOut: string;
  nights: number;
  dayType: StayDayType;
  jalaliRangeLabel: string;
  minTotalToman: number;
  perNightAllInToman: number;
  availableVillasCount: number;
  savingVsWeekendPct: number;
  savingVsWeekendToman: number;
}

export interface CalendarMatrixResponse {
  nights: number;
  hasMeaningfulSpread: boolean;
  spreadPct: number;
  days: CalendarDayPrice[];
  flexibleWindows: FlexibleWindowOption[];
  cacheHit: boolean;
}

export interface DateShiftOption {
  offsetDays: number;
  checkIn: string;
  checkOut: string;
  nights: number;
  dayType: StayDayType;
  jalaliRangeLabel: string;
  realTotalToman: number;
  winningPlatform: PlatformId;
  savingToman: number;
  savingPct: number;
  solvesUnavailability: boolean;
}

export interface VillaDateShiftsResponse {
  publicId: string;
  currentCheckIn: string;
  currentCheckOut: string;
  currentTotalToman: number;
  currentAvailable: boolean;
  bestShift: DateShiftOption | null;
  alternatives: DateShiftOption[];
}

export interface EvidenceHighlight {
  quote: string;
  source: 'review' | 'home_truth';
  platform?: PlatformId;
  ageDays?: number;
  matchedTerms: string[];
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

export interface NightBreakdown {
  weekdayNights: number;
  weekendNights: number;
  peakNights: number;
}

export interface NightlyPriceItem {
  date: string;
  jalaliLabel: string;
  priceToman: number;
  dayKind: CalendarDayKind;
  available: boolean;
  lastMinuteDiscountPct: number;
}

export interface PriceBreakdown {
  checkIn: string;
  checkOut: string;
  jalaliRangeLabel: string;
  pricingSource: 'daily_calendar' | 'rate_rule_fallback';
  nightRateToman: number;
  nightBreakdown: NightBreakdown;
  nightlyBreakdown: NightlyPriceItem[];
  staySubtotalToman: number;
  lastMinuteDiscountToman: number;
  multiNightDiscountToman: number;
  promoDiscountToman: number;
  billableGuestsCount: number;
  freeChildrenCount: number;
  extraGuestsCount: number;
  extraGuestCostToman: number;
  guestCommissionToman: number;
  realTotalToman: number;
  perPersonToman: number;
  advertisedTotalToman: number;
  priceShockPct: number;
  minStayRequired: number;
  minStaySatisfied: boolean;
  allNightsAvailable: boolean;
}

export interface EvaluatedOffer {
  platform: PlatformId;
  platformOfferId: string;
  rawTitle: string;
  url: string;
  clickoutPath: string;
  advertisedBaseNightToman: number;
  baseCapacity: number;
  maxCapacity: number;
  extraGuestFeeToman: number;
  childFreeAgeLimit?: number;
  guestFeePct: number;
  complaintWindowHours: number;
  minStayWeekday?: number;
  minStayWeekend?: number;
  isInstantBook?: boolean;
  cancellationTier?: CancellationTier;
  hasInstallmentPlan?: boolean;
  installmentLabel?: string | null;
  calendarUpdatedDaysAgo?: number;
  hostResponseMinutes?: number | null;
  isSimulatedListing?: boolean;
  weekendAvailable: boolean;
  isAvailableForQuery: boolean;
  isBookableForQuery: boolean;
  isStaleRiskOffer?: boolean;
  obfuscationRadiusM: number;
  pricing: PriceBreakdown;
}

export interface RankedVilla {
  publicId: string;
  canonicalTitle: string;
  subregion: string;
  microLocation: string;
  dataOrigin?: DataOrigin;
  propertyType?: PropertyType;
  amenities?: string[];
  vibeTags?: string[];
  bedrooms: number;
  buildingAreaSqm: number;
  landAreaSqm: number;
  photos: string[];
  bayesianRating: number;
  mergedReviewsCount: number;
  doubleBookingRisk: boolean;
  doubleBookingRiskLevel?: DoubleBookingRiskLevel;
  doubleBookingDetail?: string | null;
  lastPriceCheckedAt?: string;
  centroidLat: number;
  centroidLng: number;
  publicPinLat: number;
  publicPinLng: number;
  locationPrivacyProtected: true;
  capacityExceeded?: boolean;
  maxAllowedGuests?: number;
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
  tradeoffNote: string | null;
  hasBaseCapacitySpread: boolean;
  relaxReason?: string;
  evidenceHighlight?: EvidenceHighlight | null;
}

export interface SubregionStat {
  subregion: string;
  count: number;
  minTotalToman: number;
  avgTotalToman: number;
}

export interface VillaSearchParams {
  guests: number;
  adults?: number;
  childrenUnder5?: number;
  nights: number;
  isWeekend: boolean;
  dayType?: StayDayType;
  checkIn?: string;
  checkOut?: string;
  maxBudgetToman?: number;
  subregion?: string;
  bbox?: [number, number, number, number];
  sortMode: SortMode;
  requireVerifiedWarmPool: boolean;
  requireAsphaltRoad: boolean;
  requireSignal4g: boolean;
  requireNoStairs: boolean;
  onlyInstantBook?: boolean;
  onlyAvailable?: boolean;
  minBedrooms?: number;
  onlyVerifiedSafe?: boolean;
  propertyType?: PropertyType;
  vibe?: string;
  amenities?: string[];
  evidenceTerms?: string[];
}

export interface ResolvedDatesInfo {
  checkIn: string;
  checkOut: string;
  nights: number;
  jalaliRangeLabel: string;
}

export interface VillaSearchResponse {
  totalMatched: number;
  resolvedDates?: ResolvedDatesInfo;
  advisorSummary: string | null;
  subregionStats: SubregionStat[];
  villas: RankedVilla[];
  nearMatches: RankedVilla[];
}

export interface IntentChip {
  key: string;
  label: string;
  kind: 'hard' | 'soft' | 'guard';
}

export interface CompiledIntentResponse {
  rawQuery: string;
  guests: number;
  adults: number;
  childrenUnder5: number;
  nights: number;
  isWeekend: boolean;
  dayType: StayDayType;
  checkIn?: string;
  checkOut?: string;
  maxBudgetToman?: number;
  subregion?: string;
  propertyType?: PropertyType;
  vibe?: string;
  amenities: string[];
  evidenceTerms?: string[];
  requireVerifiedWarmPool: boolean;
  requireAsphaltRoad: boolean;
  requireSignal4g: boolean;
  requireNoStairs: boolean;
  onlyInstantBook: boolean;
  onlyVerifiedSafe: boolean;
  minBedrooms?: number;
  detectedChips: IntentChip[];
  advisorNote: string;
  modelUsed?: string;
  compilerSource: 'llm' | 'redis_cache' | 'deterministic_fallback';
}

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
