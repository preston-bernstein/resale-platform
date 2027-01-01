import { afterEach, beforeEach, expect, it } from 'vitest';
import { withRoleTx, withTenantTx } from '#generic/db.js';
import { createKeyRing } from '#generic/security/crypto.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
import {
  completeChannelOAuth,
  connectChannelPat,
  saveChannelAppCredentials,
  startPersistedOAuthConnect,
  testChannelConnection,
} from '../src/index.js';

const KEY_V1 = '3333333333333333333333333333333333333333333333333333333333333333';

let ctx: TestDbContext;
const keyRing = createKeyRing({ 1: KEY_V1 }, 1);

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

it('enforces RLS and least-privilege grants on app_credentials and oauth_states', async () => {
  await saveChannelAppCredentials({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'ebay',
    environment: 'sandbox',
    config: {
      clientId: 'ebay-app-id',
      clientSecret: 'ebay-super-secret',
      ruName: 'Preston-Resale-SBX-1234',
    },
  });

  for (const forbiddenRole of [
    'nocodb_tenant_alice',
    'resale_worker_dispatcher',
    'webhook_ingestor',
  ]) {
    await withRoleTx(ctx.pool, forbiddenRole, async (tx) => {
      await expectSqlReject(
        tx,
        () => tx.query('SELECT * FROM channels.app_credentials'),
        /permission denied/,
      );
      await expectSqlReject(
        tx,
        () => tx.query('SELECT * FROM channels.oauth_states'),
        /permission denied/,
      );
    });
  }

  // Tenant B must see zero rows under FORCE RLS
  await withTenantTx(
    ctx.pool,
    ctx.tenantB,
    async (tx) => {
      const res = await tx.query('SELECT channel FROM channels.app_credentials');
      expect(res.rows).toHaveLength(0);
    },
    { role: 'resale_app' },
  );
});

async function probeHeaders(
  channel: 'reverb' | 'discogs',
  reply: object,
  environment?: 'production',
): Promise<{ headers: Headers; probe: Awaited<ReturnType<typeof testChannelConnection>> }> {
  let seen = new Headers();
  const probe = await testChannelConnection({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel,
    ...(environment ? { environment } : {}),
    fetchImpl: (input, init) => {
      seen = new Headers(input instanceof Request ? input.headers : init?.headers);
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    },
  });
  return { headers: seen, probe };
}

it('connects Reverb via PAT and probes the live identity endpoint', async () => {
  const revConn = await connectChannelPat({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'reverb',
    environment: 'production',
    token: 'rev_pat_live_12345',
  });
  expect(revConn.authScheme).toBe('pat');

  const { headers, probe } = await probeHeaders(
    'reverb',
    { shop_name: 'Preston Vintage Gear' },
    'production',
  );
  expect(headers.get('authorization')).toBe('Bearer rev_pat_live_12345');
  expect(probe.ok).toBe(true);
  expect(probe.accountLabel).toBe('Preston Vintage Gear');
});

it('connects Discogs via PAT and probes the live identity endpoint', async () => {
  await connectChannelPat({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'discogs',
    token: 'dg_pat_99999',
    userAgent: 'MyShop/1.0 (+https://shop.local)',
  });
  const { headers, probe } = await probeHeaders('discogs', { username: 'vinyl_vault' });
  expect(headers.get('authorization')).toBe('Discogs token=dg_pat_99999');
  expect(headers.get('user-agent')).toBe('MyShop/1.0 (+https://shop.local)');
  expect(probe.ok).toBe(true);
  expect(probe.accountLabel).toBe('vinyl_vault');
});

async function startEbayOAuth() {
  await saveChannelAppCredentials({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'ebay',
    environment: 'sandbox',
    config: {
      clientId: 'ebay-client-1',
      clientSecret: 'ebay-secret-1',
      ruName: 'Preston-App-SBX',
    },
  });
  const started = await startPersistedOAuthConnect({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'ebay',
    environment: 'sandbox',
    callbackUrl: 'https://resale.homelab.tailnet/api/channels/ebay/oauth/callback',
  });
  expect(started.authorizeUrl).toContain('auth.sandbox.ebay.com');
  expect(started.authorizeUrl).toContain('redirect_uri=Preston-App-SBX');
  return started;
}

async function completeEbayOAuth(state: string) {
  let sawBasicAuth = '';
  let sawVerifier = '';
  const completed = await completeChannelOAuth({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'ebay',
    code: 'ebay-auth-code-abc',
    state,
    fetchImpl: (_input, init) => {
      const headers = new Headers(init?.headers);
      sawBasicAuth = headers.get('authorization') ?? '';
      const rawBody = typeof init?.body === 'string' ? init.body : '';
      sawVerifier = new URLSearchParams(rawBody).get('code_verifier') ?? '';
      return Promise.resolve(
        new Response(
          JSON.stringify({
            access_token: 'ebay_access_1',
            refresh_token: 'ebay_refresh_1',
            expires_in: 7200,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    },
  });
  expect(completed.status).toBe('active');
  expect(sawBasicAuth).toBe(
    `Basic ${Buffer.from('ebay-client-1:ebay-secret-1').toString('base64')}`,
  );
  expect(sawVerifier.length).toBeGreaterThanOrEqual(43);
}

it('completes eBay BYO OAuth PKCE via direct callback and rejects replay', async () => {
  const started = await startEbayOAuth();
  await completeEbayOAuth(started.state);

  // Replaying the consumed state MUST fail cleanly
  await expect(
    completeChannelOAuth({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'ebay',
      code: 'ebay-auth-code-abc',
      state: started.state,
    }),
  ).rejects.toThrow(/invalid|expired|state/i);

  // Failed 401 probe marks connection action_required
  const failedProbe = await testChannelConnection({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'ebay',
    environment: 'sandbox',
    fetchImpl: () => Promise.resolve(new Response('Unauthorized', { status: 401 })),
  });
  expect(failedProbe.ok).toBe(false);
  expect(failedProbe.httpStatus).toBe(401);
});

async function connectEtsyViaPastedUrl() {
  await saveChannelAppCredentials({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'etsy',
    environment: 'production',
    config: { clientId: 'etsy-keystring-99', shopId: '551122' },
  });
  const etsyStart = await startPersistedOAuthConnect({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'etsy',
    environment: 'production',
    callbackUrl: 'https://resale.homelab.tailnet/api/channels/etsy/oauth/callback',
  });
  const pastedUrl = `https://resale.homelab.tailnet/api/channels/etsy/oauth/callback?code=etsy-code-7&state=${encodeURIComponent(etsyStart.state)}`;
  await completeChannelOAuth({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'etsy',
    callbackUrl: pastedUrl,
    fetchImpl: () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            access_token: '12345.etsy_tok',
            refresh_token: 'etsy_ref',
            expires_in: 3600,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
  });
}

it('completes Etsy OAuth via pasted redirect URL and probes with the x-api-key header', async () => {
  await connectEtsyViaPastedUrl();
  let sawApiKey = '';
  const etsyProbe = await testChannelConnection({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'etsy',
    environment: 'production',
    fetchImpl: (input, init) => {
      const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
      sawApiKey = headers.get('x-api-key') ?? '';
      return Promise.resolve(
        new Response(JSON.stringify({ user_id: 12345, shop_id: 551122 }), { status: 200 }),
      );
    },
  });
  expect(sawApiKey).toBe('etsy-keystring-99');
  expect(etsyProbe.ok).toBe(true);
  expect(etsyProbe.accountLabel).toContain('551122');
});
