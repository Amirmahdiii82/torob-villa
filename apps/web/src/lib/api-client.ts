import type { CompiledIntentResponse, VillaSearchParams, VillaSearchResponse } from '@/lib/types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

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

export async function fetchVillaIntersection(publicId: string): Promise<GeoJSON.FeatureCollection> {
  const envelope = await requestJson<GeoJSON.FeatureCollection>(
    `/api/v1/geo/villas/${encodeURIComponent(publicId)}/intersection`,
  );
  return envelope.data;
}
