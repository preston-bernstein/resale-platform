import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKeyRing } from '#generic/crypto.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp } from '../src/worker.js';

const KEY_V1 = '4444444444444444444444444444444444444444444444444444444444444444';

describe('apps/worker — Tier-1 Channel Auth HTTP Routes (PAT, BYO OAuth, Callback & Test)', () => {
  let ctx: TestDbContext;
  const keyRing = createKeyRing({ 1: KEY_V1 }, 1);

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('connects Reverb via PAT, configures eBay BYO OAuth, finishes callback, and runs live connection tests', async () => {
    const app = await createOperatorApiApp(ctx.pool, {
      loggerEnabled: false,
      appPublicUrl: 'https://resale.homelab.tailnet',
      keyRing,
      fetchImpl: async (input) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url.includes('reverb.com/api/my/account')) {
          return new Response(JSON.stringify({ shop_name: 'Homelab Reverb' }), { status: 200 });
        }
        if (url.includes('ebay.com/identity/v1/oauth2/token')) {
          return new Response(
            JSON.stringify({
              access_token: 'eb_tok_live',
              refresh_token: 'eb_ref_live',
              expires_in: 7200,
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        if (url.includes('ebay.com/sell/inventory/v1/inventory_item')) {
          return new Response(JSON.stringify({ total: 0, inventoryItems: [] }), { status: 200 });
        }
        return new Response('not found', { status: 404 });
      },
    });
    const headers = { 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' };

    try {
      // 1. Reverb PAT connect + Test Connection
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

      // 2. eBay BYO app credentials -> OAuth start -> GET callback -> Test Connection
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
        .json<{
          channels: Array<{ id: string; authMethod: string; hasAppCredentials: boolean }>;
        }>()
        .channels.find((c) => c.id === 'ebay');
      expect(ebayEntry).toMatchObject({ authMethod: 'oauth2_pkce', hasAppCredentials: true });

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

      // 3. OAuth callback error param + paste-URL complete validation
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
});
