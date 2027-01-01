import { err, ok, type Result, ValidationError } from '#generic/errors.js';
import { isNullish } from '#generic/nullish.js';
import type { ChannelId } from '#product/coreTypes.js';
import { ConnectorRateLimitedError } from './errors.js';

const DISCOGS_LOW_BUDGET_BACKOFF_MS = 10_000;
const MS_PER_SECOND = 1000;

/**
 * Inspects standard `Retry-After` (both delta-seconds and RFC 7231 HTTP-date)
 * or Discogs `X-Discogs-Ratelimit-Remaining` headers and returns a
 * `ConnectorRateLimitedError` failure before triggering upstream bans.
 */
export function checkProviderRateLimitHeaders(
  channel: ChannelId,
  headers: Headers,
  nowMs: number,
): Result<undefined, ConnectorRateLimitedError> {
  const retryAfterMs = parseRetryAfterHeaderMs(headers, nowMs);
  if (!isNullish(retryAfterMs)) {
    return err(new ConnectorRateLimitedError(channel, retryAfterMs));
  }
  const discogsRem = headers.get('x-discogs-ratelimit-remaining')?.trim();
  if (channel === 'discogs' && discogsRem) {
    const remaining = Number(discogsRem);
    if (Number.isFinite(remaining) && remaining <= 2) {
      return err(new ConnectorRateLimitedError('discogs', DISCOGS_LOW_BUDGET_BACKOFF_MS));
    }
  }
  return ok(undefined);
}

export function buildAadScope(
  tenantId: string,
  connectionId: string,
): Result<string, ValidationError> {
  const cleanTenant = tenantId.trim();
  const cleanConn = connectionId.trim();
  if (cleanTenant.length === 0 || cleanConn.length === 0) {
    return err(new ValidationError('tenantId and connectionId must be non-empty for AAD scoping'));
  }
  return ok(`${cleanTenant.toLowerCase()}:${cleanConn.toLowerCase()}`);
}

export function isInvalidGrantError(failure: unknown): boolean {
  if (
    typeof failure === 'object' &&
    failure !== null &&
    'error' in failure &&
    (failure as { error?: unknown }).error === 'invalid_grant'
  ) {
    return true;
  }
  return /invalid_grant/i.test(String(failure));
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
