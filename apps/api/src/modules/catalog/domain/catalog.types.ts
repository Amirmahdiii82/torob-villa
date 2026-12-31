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

export interface DailyCalendarEntry {
  priceToman: number;
  available: boolean;
  minStay: number;
  dayKind: CalendarDayKind;
  lastMinuteDiscountPct?: number;
}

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
  peakNightToman?: number;
  multiNightDiscountPct: number;
  platformPromoDiscountPct?: number;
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
  dailyCalendar?: Record<string, DailyCalendarEntry>;
  obfuscatedLat: number;
  obfuscatedLng: number;
  obfuscationRadiusM: number;
}

export interface CanonicalVillaRecord {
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
  dinoMatchScore: number;
  visualMatchConfidence?: number;
  doubleBookingRisk: boolean;
  doubleBookingRiskLevel?: DoubleBookingRiskLevel;
  doubleBookingDetail?: string | null;
  lastPriceCheckedAt?: string;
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
  adults?: number;
  childrenUnder5?: number;
  nights: number;
  isWeekend: boolean;
  dayType?: StayDayType;
  checkIn?: string;
  checkOut?: string;
  weekdayNights?: number;
  weekendNights?: number;
  peakNights?: number;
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

export interface EvaluatedOffer extends PlatformOfferRecord {
  isAvailableForQuery: boolean;
  isBookableForQuery: boolean;
  isStaleRiskOffer: boolean;
  pricing: PriceBreakdown;
}

export interface PublicEvaluatedOffer extends Omit<
  EvaluatedOffer,
  'obfuscatedLat' | 'obfuscatedLng' | 'dailyCalendar'
> {
  clickoutPath: string;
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
  onlyInstantBook?: boolean;
  onlyAvailable?: boolean;
  minBedrooms?: number;
  onlyVerifiedSafe?: boolean;
  propertyType?: PropertyType;
  vibe?: string;
  amenities?: string[];
  evidenceTerms?: string[];
}

export interface SubregionStat {
  subregion: string;
  count: number;
  minTotalToman: number;
  avgTotalToman: number;
}

export interface RankedVilla extends CanonicalVillaRecord {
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

export interface PublicRankedVilla extends Omit<
  RankedVilla,
  | 'footprintGeoJson'
  | 'footprintAreaSqm'
  | 'uncertaintyReductionPct'
  | 'offers'
  | 'evaluatedOffers'
  | 'winningOffer'
  | 'highestOffer'
> {
  publicPinLat: number;
  publicPinLng: number;
  locationPrivacyProtected: true;
  capacityExceeded?: boolean;
  maxAllowedGuests?: number;
  evaluatedOffers: PublicEvaluatedOffer[];
  winningOffer: PublicEvaluatedOffer;
  highestOffer: PublicEvaluatedOffer;
}
