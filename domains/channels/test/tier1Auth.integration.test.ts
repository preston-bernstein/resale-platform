import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKeyRing } from '#generic/crypto.js';
import { withRoleTx, withTenantTx } from '#generic/db.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
import {
  completeChannelOAuth,
  connectChannelPat,
  saveChannelAppCredentials,
  startPersistedOAuthConnect,
  testChannelConnection,
} from '../src/index.js';

const KEY_V1 = '3333333333333333333333333333333333333333333333333333333333333333';

describe('Domain 4: Tier-1 Marketplace Auth (PAT, BYO OAuth PKCE, Callback & Connection Test)', () => {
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

  it('connects Reverb and Discogs via PAT and probes live identity endpoints', async () => {
    const revConn = await connectChannelPat({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'reverb',
      environment: 'production',
      token: 'rev_pat_live_12345',
    });
    expect(revConn.authScheme).toBe('pat');

    let sawReverbAuth = '';
    const revProbe = await testChannelConnection({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'reverb',
      environment: 'production',
      fetchImpl: async (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
        sawReverbAuth = headers.get('authorization') ?? '';
        return new Response(JSON.stringify({ shop_name: 'Preston Vintage Gear' }), { status: 200 });
      },
    });
    expect(sawReverbAuth).toBe('Bearer rev_pat_live_12345');
    expect(revProbe.ok).toBe(true);
    expect(revProbe.accountLabel).toBe('Preston Vintage Gear');

    await connectChannelPat({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'discogs',
      token: 'dg_pat_99999',
      userAgent: 'MyShop/1.0 (+https://shop.local)',
    });
    let sawDiscogsAuth = '';
    let sawUserAgent = '';
    const dgProbe = await testChannelConnection({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'discogs',
      fetchImpl: async (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
        sawDiscogsAuth = headers.get('authorization') ?? '';
        sawUserAgent = headers.get('user-agent') ?? '';
        return new Response(JSON.stringify({ username: 'vinyl_vault' }), { status: 200 });
      },
    });
    expect(sawDiscogsAuth).toBe('Discogs token=dg_pat_99999');
    expect(sawUserAgent).toBe('MyShop/1.0 (+https://shop.local)');
    expect(dgProbe.ok).toBe(true);
    expect(dgProbe.accountLabel).toBe('vinyl_vault');
  });

  it('completes eBay BYO OAuth PKCE via direct callback and rejects replay, plus Etsy via pasted redirect URL', async () => {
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

    let sawBasicAuth = '';
    let sawVerifier = '';
    const completed = await completeChannelOAuth({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'ebay',
      code: 'ebay-auth-code-abc',
      state: started.state,
      fetchImpl: async (_input, init) => {
        const headers = new Headers(init?.headers);
        sawBasicAuth = headers.get('authorization') ?? '';
        const rawBody = typeof init?.body === 'string' ? init.body : '';
        sawVerifier = new URLSearchParams(rawBody).get('code_verifier') ?? '';
        return new Response(
          JSON.stringify({
            access_token: 'ebay_access_1',
            refresh_token: 'ebay_refresh_1',
            expires_in: 7200,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });
    expect(completed.status).toBe('active');
    expect(sawBasicAuth).toBe(
      `Basic ${Buffer.from('ebay-client-1:ebay-secret-1').toString('base64')}`,
    );
    expect(sawVerifier.length).toBeGreaterThanOrEqual(43);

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
      fetchImpl: async () => new Response('Unauthorized', { status: 401 }),
    });
    expect(failedProbe.ok).toBe(false);
    expect(failedProbe.httpStatus).toBe(401);

    // Etsy paste-URL fallback + x-api-key probe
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
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            access_token: '12345.etsy_tok',
            refresh_token: 'etsy_ref',
            expires_in: 3600,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    });
    let sawApiKey = '';
    const etsyProbe = await testChannelConnection({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'etsy',
      environment: 'production',
      fetchImpl: async (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
        sawApiKey = headers.get('x-api-key') ?? '';
        return new Response(JSON.stringify({ user_id: 12345, shop_id: 551122 }), { status: 200 });
      },
    });
    expect(sawApiKey).toBe('etsy-keystring-99');
    expect(etsyProbe.ok).toBe(true);
    expect(etsyProbe.accountLabel).toContain('551122');
  });
});
