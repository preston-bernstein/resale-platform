import { afterEach, beforeEach, expect, it } from 'vitest';
import { createKeyRing } from '#generic/security/crypto.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp } from '../src/worker.js';

const KEY_V1 = '4444444444444444444444444444444444444444444444444444444444444444';

let ctx: TestDbContext;
const keyRing = createKeyRing({ 1: KEY_V1 }, 1);

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

type OperatorApp = Awaited<ReturnType<typeof createOperatorApiApp>>;
type Headers = Record<string, string>;

const stubChannelFetch: typeof fetch = (input) => {
  const url = input instanceof Request ? input.url : String(input);
  if (url.includes('reverb.com/api/my/account')) {
    return Promise.resolve(
      new Response(JSON.stringify({ shop_name: 'Homelab Reverb' }), { status: 200 }),
    );
  }
  if (url.includes('ebay.com/identity/v1/oauth2/token')) {
    return Promise.resolve(
      new Response(
        JSON.stringify({
          access_token: 'eb_tok_live',
          refresh_token: 'eb_ref_live',
          expires_in: 7200,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
  }
  if (url.includes('ebay.com/sell/inventory/v1/inventory_item')) {
    return Promise.resolve(
      new Response(JSON.stringify({ total: 0, inventoryItems: [] }), { status: 200 }),
    );
  }
  return Promise.resolve(new Response('not found', { status: 404 }));
};

async function connectReverbAndTest(app: OperatorApp, headers: Headers) {
  const patRes = await app.inject({
    method: 'POST',
    url: '/api/channels/reverb/pat',
    headers,
    payload: { token: 'reverb-personal-token-123', environment: 'production' },
  });
  expect(patRes.statusCode).toBe(200);
  expect(patRes.json()).toMatchObject({ channel: 'reverb', authScheme: 'pat' });

  const revTest = await app.inject({
    method: 'POST',
    url: '/api/channels/reverb/test',
    headers,
    payload: { environment: 'production' },
  });
  expect(revTest.statusCode).toBe(200);
  expect(revTest.json()).toMatchObject({ ok: true, accountLabel: 'Homelab Reverb' });
}

async function configureEbayApp(app: OperatorApp, headers: Headers) {
  const appCfg = await app.inject({
    method: 'PUT',
    url: '/api/channels/ebay/app-credentials',
    headers,
    payload: {
      environment: 'production',
      clientId: 'ebay-client-prod',
      clientSecret: 'ebay-secret-prod',
      ruName: 'Preston-Prod-RuName',
    },
  });
  expect(appCfg.statusCode).toBe(200);
  expect(appCfg.body).not.toContain('ebay-secret-prod');

  const listRes = await app.inject({ method: 'GET', url: '/api/channels', headers });
  expect(listRes.statusCode).toBe(200);
  const ebayEntry = listRes
    .json<{ channels: { id: string; authMethod: string; hasAppCredentials: boolean }[] }>()
    .channels.find((c) => c.id === 'ebay');
  expect(ebayEntry).toMatchObject({ authMethod: 'oauth2_pkce', hasAppCredentials: true });
}

async function completeEbayOAuthAndTest(app: OperatorApp, headers: Headers) {
  const startRes = await app.inject({
    method: 'POST',
    url: '/api/channels/ebay/oauth/start',
    headers,
    payload: { environment: 'production' },
  });
  expect(startRes.statusCode).toBe(200);
  const { state } = startRes.json<{ state: string; authorizeUrl: string }>();

  const cbRes = await app.inject({
    method: 'GET',
    url: `/api/channels/ebay/oauth/callback?code=eb-code-1&state=${encodeURIComponent(state)}`,
    headers: { 'x-tenant-id': ctx.tenantA, accept: 'application/json' },
  });
  expect(cbRes.statusCode).toBe(200);
  expect(cbRes.json()).toMatchObject({ channel: 'ebay', status: 'active' });

  const ebayTest = await app.inject({
    method: 'POST',
    url: '/api/channels/ebay/test',
    headers,
    payload: { environment: 'production' },
  });
  expect(ebayTest.statusCode).toBe(200);
  expect(ebayTest.json()).toMatchObject({ ok: true, httpStatus: 200 });
}

async function expectOAuthErrorsRejected(app: OperatorApp, headers: Headers) {
  const errCb = await app.inject({
    method: 'GET',
    url: '/api/channels/ebay/oauth/callback?error=access_denied&error_description=User%20cancelled',
    headers: { 'x-tenant-id': ctx.tenantA },
  });
  expect(errCb.statusCode).toBe(400);

  const badComplete = await app.inject({
    method: 'POST',
    url: '/api/channels/etsy/oauth/complete',
    headers,
    payload: { callbackUrl: 'not-a-valid-url' },
  });
  expect(badComplete.statusCode).toBe(400);
}

it('connects Reverb via PAT, configures eBay BYO OAuth, finishes callback, and runs live connection tests', async () => {
  const app = await createOperatorApiApp(ctx.pool, {
    loggerEnabled: false,
    appPublicUrl: 'https://resale.homelab.tailnet',
    keyRing,
    fetchImpl: stubChannelFetch,
  });
  const headers = { 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' };

  try {
    await connectReverbAndTest(app, headers);
    await configureEbayApp(app, headers);
    await completeEbayOAuthAndTest(app, headers);
    await expectOAuthErrorsRejected(app, headers);
  } finally {
    await app.close();
  }
});

it('rejects Tier-1 PAT/app-credential writes cleanly when MASTER_KEY_FILE keyRing is absent', async () => {
  const app = await createOperatorApiApp(ctx.pool, { loggerEnabled: false });
  try {
    const res = await app.inject({
      method: 'POST',
      url: '/api/channels/reverb/pat',
      headers: { 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' },
      payload: { token: 'rev-tok' },
    });
    expect(res.statusCode).toBe(400);
  } finally {
    await app.close();
  }
});

it('rejects the OAuth callback when the marketplace refuses the token exchange', async () => {
  const app = await createOperatorApiApp(ctx.pool, {
    loggerEnabled: false,
    appPublicUrl: 'https://resale.homelab.tailnet',
    keyRing,
    fetchImpl: () => Promise.resolve(new Response('refused', { status: 401 })),
  });
  const headers = { 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' };

  try {
    await configureEbayApp(app, headers);
    const startRes = await app.inject({
      method: 'POST',
      url: '/api/channels/ebay/oauth/start',
      headers,
      payload: { environment: 'production' },
    });
    const { state } = startRes.json<{ state: string }>();
    const res = await app.inject({
      method: 'GET',
      url: `/api/channels/ebay/oauth/callback?code=eb-code-1&state=${encodeURIComponent(state)}`,
      headers: { 'x-tenant-id': ctx.tenantA, accept: 'application/json' },
    });
    expect(res.statusCode).toBe(400);
  } finally {
    await app.close();
  }
});
