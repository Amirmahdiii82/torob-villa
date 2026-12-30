import { randomUUID } from 'node:crypto';

export const X_REQUEST_ID_HEADER = 'x-request-id';

export function resolveRequestId(rawHeader: string | string[] | undefined): string {
  const candidate = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (candidate && /^[a-zA-Z0-9._-]{4,64}$/.test(candidate)) {
    return candidate;
  }
  return randomUUID();
}

export function resolveApiVersion(url: string): string {
  const match = /^\/api\/(v\d+)\b/.exec(url);
  return match ? match[1] : 'v1';
}
