import { z } from 'zod';
import type { PublicKeyResolver } from '#channels/webhookIngress';
import { UpstreamError } from '#generic/errors.js';
import { createJsonHttpClient } from '#generic/http/httpClient.js';
import { Singleflight } from '#generic/singleflight.js';

const EBAY_KEY_FETCH_TIMEOUT_MS = 5_000;
const DEFAULT_KEY_CACHE_TTL_MS = 3_600_000;
const DEFAULT_MAX_CACHED_KEYS = 256;
const publicKeySchema = z.object({ key: z.string() });

export interface EbayKeyCacheOptions {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
}

export function buildCachedEbayPublicKeyResolver(
  baseUrl: string,
  token: string,
  fetchImpl?: typeof fetch,
  options?: EbayKeyCacheOptions,
): PublicKeyResolver {
  const ttlMs = options?.ttlMs ?? DEFAULT_KEY_CACHE_TTL_MS;
  const maxEntries = Math.max(1, options?.maxEntries ?? DEFAULT_MAX_CACHED_KEYS);
  const now = options?.now ?? Date.now;
  const cache = new Map<string, { pem: string; expiresAt: number }>();
  const inflight = new Singleflight<string>();
  const http = createJsonHttpClient({
    baseUrl,
    defaultHeaders: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    timeoutMs: EBAY_KEY_FETCH_TIMEOUT_MS,
    fetchImpl,
  });
  return (kid: string) => {
    const cached = cache.get(kid);
    if (cached && cached.expiresAt > now()) return Promise.resolve(cached.pem);
    if (cached) cache.delete(kid);
    return inflight.run(kid, async () => {
      const res = await http(`/commerce/notification/v1/public_key/${encodeURIComponent(kid)}`);
      if (!res.ok) {
        throw new UpstreamError('eBay', `public key fetch failed (${res.status})`, {
          status: res.status,
        });
      }
      const pem = await parsePublicKeyPem(res);
      storeBoundedKey(cache, kid, { pem, expiresAt: now() + ttlMs }, maxEntries);
      return pem;
    });
  };
}

async function parsePublicKeyPem(res: Response): Promise<string> {
  let raw: unknown;
  try {
    raw = await res.json();
  } catch (err) {
    throw new UpstreamError('eBay', 'public key response was not valid JSON', {
      retryable: false,
      cause: err,
    });
  }
  const parsed = publicKeySchema.safeParse(raw);
  const key = parsed.success ? parsed.data.key.trim() : '';
  if (!key) {
    throw new UpstreamError('eBay', 'public key response missing key', { retryable: false });
  }
  return key;
}

function storeBoundedKey(
  cache: Map<string, { pem: string; expiresAt: number }>,
  kid: string,
  entry: { pem: string; expiresAt: number },
  maxEntries: number,
): void {
  if (cache.has(kid)) cache.delete(kid);
  while (cache.size >= maxEntries) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  cache.set(kid, entry);
}

/** The eBay key resolver, or `undefined` when the notification API is not configured. */
export function configuredEbayKeyResolver(env: {
  EBAY_NOTIFICATION_API_BASE?: string | undefined;
  EBAY_NOTIFICATION_ACCESS_TOKEN?: string | undefined;
}): PublicKeyResolver | undefined {
  const { EBAY_NOTIFICATION_API_BASE: base, EBAY_NOTIFICATION_ACCESS_TOKEN: token } = env;
  return base && token ? buildCachedEbayPublicKeyResolver(base, token) : undefined;
}
