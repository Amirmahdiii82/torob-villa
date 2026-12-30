import { createHash } from 'node:crypto';

export function weakEtagFor(payload: unknown): string {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const digest = createHash('sha256').update(serialized).digest('hex').slice(0, 16);
  return `W/"${digest}"`;
}

function stripWeakPrefix(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith('W/') ? trimmed.slice(2) : trimmed;
}

export function matchesIfNoneMatch(headerValue: string | undefined, currentEtag: string): boolean {
  if (!headerValue) return false;
  const trimmed = headerValue.trim();
  if (trimmed === '*') return true;

  const target = stripWeakPrefix(currentEtag);
  return trimmed
    .split(',')
    .map(stripWeakPrefix)
    .some((candidate) => candidate === target);
}
