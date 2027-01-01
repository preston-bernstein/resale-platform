import { describe, expect, it } from 'vitest';
import { unwrap, ValidationError } from '#generic/errors.js';
import type { ChannelId } from '#product/coreTypes.js';
import { errorOf } from '#test/resultError.js';
import {
  buildAadScope,
  checkProviderRateLimitHeaders,
  isInvalidGrantError,
} from '../../src/core/rateLimits.js';

const NOW_MS = Date.parse('2030-01-01T00:00:00Z');

const waitFor = (channel: ChannelId, headers: Record<string, string>): number | null => {
  const result = checkProviderRateLimitHeaders(channel, new Headers(headers), NOW_MS);
  return result.ok ? null : result.error.retryAfterMs;
};

describe('provider rate limit headers', () => {
  it.each([
    ['0', 0],
    ['2', 2000],
    ['1.5', 1500],
    ['Tue, 01 Jan 2030 00:00:05 GMT', 5000],
    ['Mon, 31 Dec 2029 23:59:00 GMT', 0],
  ])('reads Retry-After %s', (value, expected) => {
    expect(waitFor('ebay', { 'retry-after': value })).toBe(expected);
  });

  it.each(['', '   ', 'soon'])('ignores the Retry-After value "%s"', (value) => {
    expect(waitFor('ebay', { 'retry-after': value })).toBeNull();
  });

  it.each([
    ['0', 10_000],
    ['2', 10_000],
    ['3', null],
    ['many', null],
    ['', null],
  ])('backs off on a Discogs remaining budget of "%s"', (value, expected) => {
    expect(waitFor('discogs', { 'x-discogs-ratelimit-remaining': value })).toBe(expected);
  });

  it('reads the Discogs budget header for Discogs only', () => {
    expect(waitFor('ebay', { 'x-discogs-ratelimit-remaining': '0' })).toBeNull();
    expect(waitFor('discogs', {})).toBeNull();
  });
});

describe('credential scope and grant errors', () => {
  it.each([
    ['', 'c'],
    ['t', '  '],
  ])('refuses the empty scope part in "%s" / "%s"', (tenant, connection) => {
    expect(errorOf(buildAadScope(tenant, connection))).toBeInstanceOf(ValidationError);
    expect(errorOf(buildAadScope(tenant, connection)).message).toMatch(/must be non-empty/);
  });

  it('lower-cases and joins the two parts', () => {
    expect(unwrap(buildAadScope(' AB ', 'Cd '))).toBe('ab:cd');
  });

  it.each([{ error: 'invalid_grant' }, new Error('400 INVALID_GRANT'), 'invalid_grant'])(
    'treats %o as a revoked grant',
    (err) => {
      expect(isInvalidGrantError(err)).toBe(true);
    },
  );

  it.each([{ error: 'invalid_client' }, {}, null, undefined, new Error('timeout')])(
    'does not treat %o as a revoked grant',
    (err) => {
      expect(isInvalidGrantError(err)).toBe(false);
    },
  );
});
