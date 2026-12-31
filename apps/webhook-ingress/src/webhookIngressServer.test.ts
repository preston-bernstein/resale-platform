import { expect, it } from 'vitest';
import {
  buildCachedEbayPublicKeyResolver,
  redactWebhookPathToken,
} from './webhookIngressServer.js';

const PATH_TOKEN = 'reverb_http_route_token_9876543210';

it('redacts the webhook path token before query and fragment', () => {
  expect(redactWebhookPathToken(`/webhooks/reverb/${PATH_TOKEN}?a=1`)).toBe(
    '/webhooks/reverb/[REDACTED]?a=1',
  );
  expect(redactWebhookPathToken(`/webhooks/reverb/${PATH_TOKEN}#frag`)).toBe(
    '/webhooks/reverb/[REDACTED]#frag',
  );
});

it('caches eBay public keys with a bounded size and a TTL', async () => {
  let keyFetches = 0;
  let clockMs = 1_000;
  const resolver = buildCachedEbayPublicKeyResolver(
    'https://api.sandbox.ebay.com',
    'app-tok',
    () => {
      keyFetches++;
      return Promise.resolve(
        new Response(JSON.stringify({ key: `KEY-${keyFetches}` }), { status: 200 }),
      );
    },
    { ttlMs: 500, maxEntries: 2, now: () => clockMs },
  );
  expect(await resolver('kid-1')).toBe('KEY-1');
  expect(await resolver('kid-1')).toBe('KEY-1');
  expect(keyFetches).toBe(1);
  // Bounded eviction at maxEntries=2
  expect(await resolver('kid-2')).toBe('KEY-2');
  expect(await resolver('kid-3')).toBe('KEY-3');
  expect(await resolver('kid-1')).toBe('KEY-4');
  // TTL expiry forces refresh
  clockMs += 1_000;
  expect(await resolver('kid-1')).toBe('KEY-5');
});
