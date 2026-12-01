import type { PublicKeyResolver } from '#channels/webhookIngress';
import { UpstreamError } from '#generic/errors.js';
import { createJsonHttpClient } from '#generic/httpClient.js';
import { Singleflight } from '#generic/singleflight.js';

const EBAY_KEY_FETCH_TIMEOUT_MS = 5_000;

export function buildCachedEbayPublicKeyResolver(
  baseUrl: string,
  token: string,
  fetchImpl?: typeof fetch,
): PublicKeyResolver {
  const cache = new Map<string, string>();
  const inflight = new Singleflight<string>();
  const http = createJsonHttpClient({
    baseUrl,
    defaultHeaders: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    timeoutMs: EBAY_KEY_FETCH_TIMEOUT_MS,
    fetchImpl,
  });
  return (kid: string) => {
    const cached = cache.get(kid);
    if (cached) return Promise.resolve(cached);
    return inflight.run(kid, async () => {
      const res = await http(`/commerce/notification/v1/public_key/${encodeURIComponent(kid)}`);
      if (!res.ok) {
        throw new UpstreamError('eBay', `public key fetch failed (${res.status})`, {
          status: res.status,
        });
      }
      const data = (await res.json()) as { key?: string };
      if (!data.key) {
        throw new UpstreamError('eBay', 'public key response missing key', { retryable: false });
      }
      cache.set(kid, data.key);
      return data.key;
    });
  };
}
