import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import {
  buildCachedEbayPublicKeyResolver,
  createWebhookIngressApp,
  redactWebhookPathToken,
} from '../src/webhookIngressServer.js';

describe('apps/webhook-ingress — Isolated Public Webhook Server Integration', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('serves /healthz, hides /openapi.json, rejects tampered HMAC with 401, and accepts verified webhooks with 202', async () => {
    const pathToken = 'reverb_http_route_token_9876543210';
    const secret = 'whsec_http_test_secret';

    await ctx.asTenant(ctx.tenantA, async (tx) => {
      const connId = (
        await tx.query<{ id: string }>(
          `INSERT INTO channels.connections (channel, environment, execution_mode, status)
           VALUES ('reverb', 'sandbox', 'api', 'active') RETURNING id`,
        )
      ).rows[0]!.id;

      await tx.query(
        `INSERT INTO channels.webhook_endpoints (connection_id, channel, path_token, verification_secret)
         VALUES ($1, 'reverb', $2, $3)`,
        [connId, pathToken, secret],
      );
    });

    const whApp = await createWebhookIngressApp({ pool: ctx.pool, loggerEnabled: false });
    try {
      const health = await whApp.inject({ method: 'GET', url: '/healthz' });
      expect(health.statusCode).toBe(200);
      expect(health.json()).toEqual({ ok: true, service: 'webhook-ingress' });

      // Public webhook ingress must NOT expose OpenAPI docs
      const whDocs = await whApp.inject({ method: 'GET', url: '/openapi.json' });
      expect(whDocs.statusCode).toBe(404);

      const payload = JSON.stringify({ event_id: 'http-evt-1', topic: 'orders/paid' });
      const badRes = await whApp.inject({
        method: 'POST',
        url: `/webhooks/reverb/${pathToken}`,
        headers: { 'x-reverb-signature': 'deadbeef', 'content-type': 'application/json' },
        payload,
      });
      expect(badRes.statusCode).toBe(401);

      const goodSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
      const goodRes = await whApp.inject({
        method: 'POST',
        url: `/webhooks/reverb/${pathToken}`,
        headers: {
          'x-reverb-signature': goodSig,
          'x-webhook-timestamp': String(Math.floor(Date.now() / 1000)),
          'content-type': 'application/json',
        },
        payload,
      });
      expect(goodRes.statusCode).toBe(202);

      // URL redaction (query + fragment) & bounded/TTL eBay public key cache
      expect(redactWebhookPathToken(`/webhooks/reverb/${pathToken}?a=1`)).toBe(
        '/webhooks/reverb/[REDACTED]?a=1',
      );
      expect(redactWebhookPathToken(`/webhooks/reverb/${pathToken}#frag`)).toBe(
        '/webhooks/reverb/[REDACTED]#frag',
      );
      let keyFetches = 0;
      let clockMs = 1_000;
      const resolver = buildCachedEbayPublicKeyResolver(
        'https://api.sandbox.ebay.com',
        'app-tok',
        async () => {
          keyFetches++;
          return new Response(JSON.stringify({ key: `KEY-${keyFetches}` }), { status: 200 });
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
    } finally {
      await whApp.close();
    }
  });
});
