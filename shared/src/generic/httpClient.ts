import { differenceInMilliseconds } from 'date-fns';
import ky, { HTTPError } from 'ky';
import { HTTP_STATUS } from './http.js';

const DEFAULT_HTTP_TIMEOUT_MS = 15_000;
const MS_PER_SECOND = 1000;
const MIN_RETRY_AFTER_MS = 1000;
// WHY: 24h ceiling prevents 32-bit timer overflow or multi-year stalls from hostile Retry-After headers.
const MAX_RETRY_AFTER_MS = 86_400_000;
const DEFAULT_RETRY_AFTER_FALLBACK_MS = 60_000;
const RETRYABLE_STATUS_CODES = [
  HTTP_STATUS.REQUEST_TIMEOUT,
  HTTP_STATUS.BAD_GATEWAY,
  HTTP_STATUS.SERVICE_UNAVAILABLE,
  HTTP_STATUS.GATEWAY_TIMEOUT,
];

export interface JsonHttpClientOptions {
  baseUrl?: string;
  defaultHeaders?: Record<string, string>;
  timeoutMs?: number | undefined;
  retryLimit?: number;
  fetchImpl?: typeof fetch | undefined;
}

export type JsonHttpFetch = (pathOrUrl: string, init?: RequestInit) => Promise<Response>;

/**
 * Product-agnostic resilient HTTP client wrapper powered by `ky` (MIT).
 * Keeps `throwHttpErrors: true` internally so `ky` executes configured status-code retries,
 * then unwraps `HTTPError` responses so callers receive every HTTP `Response` cleanly.
 */
export function createJsonHttpClient(options: JsonHttpClientOptions = {}): JsonHttpFetch {
  const base = options.baseUrl ? options.baseUrl.replace(/\/+$/, '') : '';
  const client = ky.create({
    timeout: options.timeoutMs ?? DEFAULT_HTTP_TIMEOUT_MS,
    throwHttpErrors: true,
    retry: {
      limit: options.retryLimit ?? 2,
      methods: ['get', 'put', 'delete'],
      statusCodes: RETRYABLE_STATUS_CODES,
    },
    ...(options.fetchImpl ? { fetch: options.fetchImpl } : {}),
  });

  return async (pathOrUrl: string, init: RequestInit = {}): Promise<Response> => {
    try {
      return await client(resolveRequestUrl(base, pathOrUrl), {
        ...init,
        headers: mergeRequestHeaders(options.defaultHeaders, init.headers),
      });
    } catch (err) {
      if (err instanceof HTTPError) {
        return err.response;
      }
      throw err;
    }
  };
}

/**
 * Parses standard RFC 7231 `Retry-After` header (delta-seconds or HTTP-date)
 * into milliseconds (clamped to `[1000ms, 24h]`), or returns `null` when absent/blank.
 */
export function parseRetryAfterMs(headers: Headers): number | null {
  const raw = headers.get('retry-after')?.trim();
  if (!raw) return null;
  const sec = Number(raw);
  if (Number.isFinite(sec)) {
    return Math.min(MAX_RETRY_AFTER_MS, Math.max(MIN_RETRY_AFTER_MS, sec * MS_PER_SECOND));
  }
  const dateMs = Date.parse(raw);
  return Number.isFinite(dateMs)
    ? Math.min(
        MAX_RETRY_AFTER_MS,
        Math.max(MIN_RETRY_AFTER_MS, differenceInMilliseconds(new Date(dateMs), new Date())),
      )
    : DEFAULT_RETRY_AFTER_FALLBACK_MS;
}

function resolveRequestUrl(base: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (!base) return pathOrUrl;
  return pathOrUrl.startsWith('/') ? `${base}${pathOrUrl}` : `${base}/${pathOrUrl}`;
}

function mergeRequestHeaders(
  defaults: Record<string, string> | undefined,
  override: RequestInit['headers'],
): Headers {
  const merged = new Headers(defaults);
  if (override) {
    new Headers(override).forEach((value, key) => {
      merged.set(key, value);
    });
  }
  return merged;
}

/** The parsed URL with whether it uses http or https, or null when `raw` is not a URL. */
export function parseHttpUrl(raw: string): { url: URL; isHttp: boolean } | null {
  try {
    const url = new URL(raw);
    return { url, isHttp: url.protocol === 'http:' || url.protocol === 'https:' };
  } catch {
    return null;
  }
}
