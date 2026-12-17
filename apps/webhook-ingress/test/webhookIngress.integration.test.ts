import crypto from 'node:crypto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import { createWebhookIngressApp } from '../src/webhookIngressServer.js';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

const PATH_TOKEN = 'reverb_http_route_token_9876543210';
const SECRET = 'whsec_http_test_secret';
const PAYLOAD = JSON.stringify({ event_id: 'http-evt-1', topic: 'orders/paid' });

async function seedReverbEndpoint() {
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
      [connId, PATH_TOKEN, SECRET],
    );
  });
}

async function withIngressApp(
  run: (app: Awaited<ReturnType<typeof createWebhookIngressApp>>) => Promise<void>,
) {
  await seedReverbEndpoint();
  const app = await createWebhookIngressApp({ pool: ctx.pool, loggerEnabled: false });
  try {
    await run(app);
  } finally {
    await app.close();
  }
}

it('serves /healthz and hides /openapi.json on the public ingress', async () => {
  await withIngressApp(async (app) => {
    const health = await app.inject({ method: 'GET', url: '/healthz' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ ok: true, service: 'webhook-ingress' });

    const docs = await app.inject({ method: 'GET', url: '/openapi.json' });
    expect(docs.statusCode).toBe(404);
  });
});

it('rejects a tampered HMAC with 401', async () => {
  await withIngressApp(async (app) => {
    const badRes = await app.inject({
      method: 'POST',
      url: `/webhooks/reverb/${PATH_TOKEN}`,
      headers: { 'x-reverb-signature': 'deadbeef', 'content-type': 'application/json' },
      payload: PAYLOAD,
    });
    expect(badRes.statusCode).toBe(401);
  });
});

it('accepts a verified webhook with 202', async () => {
  await withIngressApp(async (app) => {
    const goodSig = crypto.createHmac('sha256', SECRET).update(PAYLOAD).digest('hex');
    const goodRes = await app.inject({
      method: 'POST',
      url: `/webhooks/reverb/${PATH_TOKEN}`,
      headers: {
        'x-reverb-signature': goodSig,
        'x-webhook-timestamp': String(Math.floor(Date.now() / 1000)),
        'content-type': 'application/json',
      },
      payload: PAYLOAD,
    });
    expect(goodRes.statusCode).toBe(202);
  });
});
