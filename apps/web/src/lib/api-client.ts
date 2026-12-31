import type {
  CalendarMatrixResponse,
  CompiledIntentResponse,
  FlexibleDatePattern,
  LiveQuoteResult,
  RankedVilla,
  StayDayType,
  VillaDateShiftsResponse,
  VillaSearchParams,
  VillaSearchResponse,
} from '@/lib/types';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

interface ApiEnvelope<T> {
  timestamp: string;
  apiVersion: string;
  requestId: string;
  status: number;
  tookMs: number;
  data: T;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
  const res = await fetch(`${API_BASE}${path}`, {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`API ${path} failed with HTTP ${res.status}`);
  }
  return (await res.json()) as ApiEnvelope<T>;
}

export function buildClickoutUrl(clickoutPath: string): string {
  if (clickoutPath.startsWith('http://') || clickoutPath.startsWith('https://')) {
    return clickoutPath;
  }
  return `${API_BASE}${clickoutPath}`;
}

export async function searchVillas(params: VillaSearchParams): Promise<{
  data: VillaSearchResponse;
  tookMs: number;
}> {
  const envelope = await requestJson<VillaSearchResponse>('/api/v1/villas/search', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return { data: envelope.data, tookMs: envelope.tookMs };
}

export async function fetchVillaById(
  publicId: string,
  stay: {
    guests: number;
    adults?: number;
    childrenUnder5?: number;
    nights: number;
    isWeekend: boolean;
    dayType?: StayDayType;
    checkIn?: string;
    checkOut?: string;
  },
): Promise<RankedVilla> {
  const qs = new URLSearchParams({
    guests: String(stay.guests),
    nights: String(stay.nights),
    isWeekend: String(stay.isWeekend),
  });
  if (stay.adults !== undefined) qs.set('adults', String(stay.adults));
  if (stay.childrenUnder5 !== undefined) qs.set('childrenUnder5', String(stay.childrenUnder5));
  if (stay.dayType) qs.set('dayType', stay.dayType);
  if (stay.checkIn) qs.set('checkIn', stay.checkIn);
  if (stay.checkOut) qs.set('checkOut', stay.checkOut);

  const envelope = await requestJson<RankedVilla>(
    `/api/v1/villas/${encodeURIComponent(publicId)}?${qs.toString()}`,
  );
  return envelope.data;
}

export async function compileNaturalIntent(query: string): Promise<CompiledIntentResponse> {
  const envelope = await requestJson<CompiledIntentResponse>('/api/v1/intent/compile', {
    method: 'POST',
    body: JSON.stringify({ query }),
  });
  return envelope.data;
}

export async function fetchCorridorOsmGeoJson(): Promise<GeoJSON.FeatureCollection> {
  const envelope = await requestJson<{ corridor: GeoJSON.FeatureCollection }>(
    '/api/v1/geo/corridor-layers',
  );
  return envelope.data.corridor;
}

export async function fetchVillaApproximateZone(
  publicId: string,
): Promise<GeoJSON.FeatureCollection> {
  const envelope = await requestJson<GeoJSON.FeatureCollection>(
    `/api/v1/geo/villas/${encodeURIComponent(publicId)}/approximate-zone`,
  );
  return envelope.data;
}

export async function fetchVillaLiveQuotes(
  publicId: string,
  stay: {
    guests: number;
    adults?: number;
    childrenUnder5?: number;
    nights: number;
    isWeekend: boolean;
    dayType?: StayDayType;
    checkIn?: string;
    checkOut?: string;
  },
): Promise<LiveQuoteResult[]> {
  const qs = new URLSearchParams({
    guests: String(stay.guests),
    nights: String(stay.nights),
    isWeekend: String(stay.isWeekend),
  });
  if (stay.adults !== undefined) qs.set('adults', String(stay.adults));
  if (stay.childrenUnder5 !== undefined) qs.set('childrenUnder5', String(stay.childrenUnder5));
  if (stay.dayType) qs.set('dayType', stay.dayType);
  if (stay.checkIn) qs.set('checkIn', stay.checkIn);
  if (stay.checkOut) qs.set('checkOut', stay.checkOut);

  const envelope = await requestJson<{ quotes: LiveQuoteResult[] }>(
    `/api/v1/villas/${encodeURIComponent(publicId)}/live-quotes?${qs.toString()}`,
  );
  return envelope.data.quotes;
}

export async function fetchCalendarMatrix(
  params: VillaSearchParams,
  pattern: FlexibleDatePattern = 'any',
  signal?: AbortSignal,
): Promise<CalendarMatrixResponse> {
  const envelope = await requestJson<CalendarMatrixResponse>('/api/v1/villas/calendar-matrix', {
    method: 'POST',
    signal,
    body: JSON.stringify({ ...params, pattern }),
  });
  return envelope.data;
}

export async function fetchVillaDateShifts(
  publicId: string,
  stay: {
    guests: number;
    adults?: number;
    childrenUnder5?: number;
    nights: number;
    isWeekend: boolean;
    dayType?: StayDayType;
    checkIn?: string;
    checkOut?: string;
  },
  signal?: AbortSignal,
): Promise<VillaDateShiftsResponse> {
  const qs = new URLSearchParams({
    guests: String(stay.guests),
    nights: String(stay.nights),
    isWeekend: String(stay.isWeekend),
  });
  if (stay.adults !== undefined) qs.set('adults', String(stay.adults));
  if (stay.childrenUnder5 !== undefined) qs.set('childrenUnder5', String(stay.childrenUnder5));
  if (stay.dayType) qs.set('dayType', stay.dayType);
  if (stay.checkIn) qs.set('checkIn', stay.checkIn);
  if (stay.checkOut) qs.set('checkOut', stay.checkOut);

  const envelope = await requestJson<VillaDateShiftsResponse>(
    `/api/v1/villas/${encodeURIComponent(publicId)}/date-shifts?${qs.toString()}`,
    { signal },
  );
  return envelope.data;
}
