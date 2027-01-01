import { expect, it } from 'vitest';
import {
  ConnectorRateLimitedError,
  createChannelRegistry,
  createDiscogsAdapter,
  createEbayAdapter,
  createEtsyAdapter,
  createOAuth2RefreshFn,
  createPkcePair,
  createReverbAdapter,
} from '../src/index.js';

const TEST_ITEM_ID = '11111111-1111-4111-8111-111111111111';

function requestUrl(input: Parameters<typeof fetch>[0]): string {
  return input instanceof Request ? input.url : String(input);
}

it('pushes eBay Level 0 rules and sends proactive offers against the sandbox host', async () => {
  const ebayCalls: string[] = [];
  const ebay = createEbayAdapter({
    sandbox: true,
    fetchImpl: (input, init) => {
      const method = input instanceof Request ? input.method : (init?.method ?? 'GET');
      ebayCalls.push(`${method} ${requestUrl(input)}`);
      return Promise.resolve(
        new Response(
          JSON.stringify({ offerId: 'OF-1', listingId: 'LI-1', offers: [{ offerId: 'WO-1' }] }),
          { status: 200 },
        ),
      );
    },
  });
  const ebCreated = await ebay.listingPort!.createListing('tok', {
    itemId: TEST_ITEM_ID,
    title: 'Test Guitar',
    description: 'Clean',
    conditionLabel: 'USED_VERY_GOOD',
    priceCents: 50000,
    photoKeys: [],
  });
  expect(ebCreated.externalListingId).toBe('OF-1');
  expect(ebCreated.externalUrl).toContain('/itm/LI-1');
  const ebRules = await ebay.negotiationRulesPort!.pushNativeRules('tok', 'OF-1', {
    offersEnabled: true,
    autoAcceptCents: 46000,
    autoDeclineCents: 40000,
  });
  expect(ebRules.applied).toBe(true);
  const ebProactive = await ebay.offerApiPort!.sendProactiveOffer!('tok', 'LI-1', 45000);
  expect(ebProactive.externalOfferId).toBe('WO-1');
  expect(
    ebayCalls.some((c) => new URL(c.split(' ')[1] ?? '').hostname === 'api.sandbox.ebay.com'),
  ).toBe(true);
});

it('lists Reverb offers with HAL+JSON headers', async () => {
  let sawHalHeader = false;
  const reverb = createReverbAdapter({
    sandbox: true,
    fetchImpl: (input, init) => {
      const accept =
        input instanceof Request
          ? input.headers.get('accept')
          : (init?.headers as Record<string, string> | undefined)?.['Accept'];
      if (accept === 'application/hal+json') sawHalHeader = true;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            offers: [
              { id: 77, listing_id: 55, buyer_name: 'gearhead', price: { amount_cents: 85000 } },
            ],
          }),
          { status: 200 },
        ),
      );
    },
  });
  const revOffers = await reverb.offerApiPort!.listOpenOffers('tok');
  expect(sawHalHeader).toBe(true);
  expect(revOffers[0]?.externalOfferId).toBe('77');
  expect(revOffers[0]?.buyerOfferCents).toBe(85000);
});

const DISCOGS_UA = 'ResalePlatform/1.0 (+https://homelab.local)';

it('applies the Discogs 429 rate-limit guard but never discards 201 writes on low budget', async () => {
  const discogs429 = createDiscogsAdapter({
    userAgent: DISCOGS_UA,
    fetchImpl: () =>
      Promise.resolve(
        new Response(JSON.stringify({ message: 'rate limited' }), {
          status: 429,
          headers: { 'X-Discogs-Ratelimit-Remaining': '0' },
        }),
      ),
  });
  await expect(
    discogs429.negotiationRulesPort!.pushNativeRules('pat', '901', {
      offersEnabled: true,
      autoAcceptCents: null,
      autoDeclineCents: null,
    }),
  ).rejects.toThrow(ConnectorRateLimitedError);

  const discogsLowBudgetWrite = createDiscogsAdapter({
    userAgent: DISCOGS_UA,
    fetchImpl: () =>
      Promise.resolve(
        new Response(JSON.stringify({ listing_id: 901 }), {
          status: 201,
          headers: { 'X-Discogs-Ratelimit-Remaining': '1' },
        }),
      ),
  });
  const dgCreated = await discogsLowBudgetWrite.listingPort!.createListing('pat', {
    itemId: TEST_ITEM_ID,
    title: 'Kind of Blue LP',
    description: 'Clean',
    conditionLabel: 'VG+',
    priceCents: 4500,
    photoKeys: [],
    categorySpecific: { discogs_release_id: 12345 },
  });
  expect(dgCreated.externalListingId).toBe('901');
});

it('creates PKCE pairs and refreshes OAuth2 tokens through oauth4webapi', async () => {
  const pkce = await createPkcePair();
  expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(43);
  const oauthRefresh = createOAuth2RefreshFn({
    issuer: 'https://api.etsy.com',
    tokenEndpoint: 'https://api.etsy.com/v3/public/oauth/token',
    clientId: 'etsy-client',
    authMethod: 'none',
    fetchImpl: () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            access_token: 'oauth4webapi_access',
            token_type: 'Bearer',
            refresh_token: 'oauth4webapi_refresh',
            expires_in: 3600,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
  });
  const refreshed = await oauthRefresh('old_rt');
  expect(refreshed.accessToken).toBe('oauth4webapi_access');
  expect(refreshed.refreshToken).toBe('oauth4webapi_refresh');
});

it('defaults Etsy listings to draft and sends the API key header', async () => {
  let etsyStateSent = '';
  let etsyApiKeyHeader = '';
  const etsy = createEtsyAdapter({
    apiKey: 'key123:secret456',
    shopId: '999',
    draftOnlyDefault: true,
    fetchImpl: async (input, init) => {
      etsyApiKeyHeader =
        (input instanceof Request
          ? input.headers.get('x-api-key')
          : (init?.headers as Record<string, string> | undefined)?.['x-api-key']) ?? '';
      const bodyText =
        input instanceof Request
          ? await input.clone().text()
          : await new Response(init?.body ?? '').text();
      etsyStateSent = (JSON.parse(bodyText) as { state: string }).state;
      return new Response(JSON.stringify({ listing_id: 4242 }), { status: 200 });
    },
  });
  await etsy.listingPort!.createListing('tok', {
    itemId: TEST_ITEM_ID,
    title: 'Vintage Jacket',
    description: '1980s denim',
    conditionLabel: 'EUC',
    priceCents: 9500,
    photoKeys: [],
  });
  expect(etsyApiKeyHeader).toBe('key123:secret456');
  expect(etsyStateSent).toBe('draft');
});

it('exposes Tier 2 and local channel capability contracts through the registry', () => {
  const registry = createChannelRegistry({ etsyApiKey: 'k:s', etsyShopId: '1' });
  expect(registry.get('depop')?.capabilities.bindingMode).toBe('non_binding');
  expect(registry.get('grailed')?.capabilities.bindingMode).toBe('binding_instant');
  expect(registry.get('discogs')?.capabilities.supportsCounter).toBe(false);
  expect(registry.get('fb_marketplace')?.capabilities.executionModes).toEqual([
    'assisted',
    'automated',
  ]);
  expect(registry.get('offerup')?.capabilities.executionModes).toEqual(['assisted']);
  expect(registry.get('craigslist')?.capabilities.executionModes).toEqual(['assisted']);
});
