import { ValidationError } from '#generic/errors.js';
import { isNullish } from '#generic/nullish.js';
import type { ChannelId } from '#product/coreTypes.js';
import { ConnectorRateLimitedError } from './errors.js';

const DISCOGS_LOW_BUDGET_BACKOFF_MS = 10_000;
const MS_PER_SECOND = 1000;

/**
 * Inspects standard `Retry-After` (both delta-seconds and RFC 7231 HTTP-date)
 * or Discogs `X-Discogs-Ratelimit-Remaining` headers and throws
 * `ConnectorRateLimitedError` before triggering upstream bans.
 */
export function checkProviderRateLimitHeaders(
  channel: ChannelId,
  headers: Headers,
  nowMs: number,
): void {
  const retryAfterMs = parseRetryAfterHeaderMs(headers, nowMs);
  if (!isNullish(retryAfterMs)) {
    throw new ConnectorRateLimitedError(channel, retryAfterMs);
  }
  const discogsRem = headers.get('x-discogs-ratelimit-remaining')?.trim();
  if (channel === 'discogs' && discogsRem) {
    const remaining = Number(discogsRem);
    if (Number.isFinite(remaining) && remaining <= 2) {
      throw new ConnectorRateLimitedError('discogs', DISCOGS_LOW_BUDGET_BACKOFF_MS);
    }
  }
}

export function buildAadScope(tenantId: string, connectionId: string): string {
  const cleanTenant = tenantId.trim();
  const cleanConn = connectionId.trim();
  if (cleanTenant.length === 0 || cleanConn.length === 0) {
    throw new ValidationError('tenantId and connectionId must be non-empty for AAD scoping');
  }
  return `${cleanTenant.toLowerCase()}:${cleanConn.toLowerCase()}`;
}

export function isInvalidGrantError(err: unknown): boolean {
  if (
    typeof err === 'object' &&
    err !== null &&
    'error' in err &&
    (err as { error?: unknown }).error === 'invalid_grant'
  ) {
    return true;
  }
  return /invalid_grant/i.test(String(err));
}

function parseRetryAfterHeaderMs(headers: Headers, nowMs: number): number | null {
  const retryAfter = headers.get('retry-after')?.trim();
  if (!retryAfter) return null;
  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * MS_PER_SECOND);
  }
  const parsedDateMs = Date.parse(retryAfter);
  if (Number.isFinite(parsedDateMs)) {
    return Math.max(0, parsedDateMs - nowMs);
  }
  return null;
}
