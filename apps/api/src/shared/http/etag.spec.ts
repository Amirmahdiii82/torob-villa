import { describe, expect, it } from 'vitest';

import { matchesIfNoneMatch, weakEtagFor } from '#http/etag.js';

describe('weak ETag helpers', () => {
  it('produces stable weak ETags regardless of repeated serialization', () => {
    const payload = { id: 'villa-1', count: 4 };
    const first = weakEtagFor(payload);
    const second = weakEtagFor({ id: 'villa-1', count: 4 });

    expect(first).toMatch(/^W\/"[a-f0-9]{16}"$/);
    expect(first).toBe(second);
  });

  it('matches weak and strong ETag lists and wildcard headers per RFC 9110', () => {
    const tag = weakEtagFor({ ok: true });
    const bare = tag.slice(2);

    expect(matchesIfNoneMatch(tag, tag)).toBe(true);
    expect(matchesIfNoneMatch(bare, tag)).toBe(true);
    expect(matchesIfNoneMatch(`"other", ${tag}`, tag)).toBe(true);
    expect(matchesIfNoneMatch('*', tag)).toBe(true);
    expect(matchesIfNoneMatch('"different"', tag)).toBe(false);
    expect(matchesIfNoneMatch(undefined, tag)).toBe(false);
  });
});
