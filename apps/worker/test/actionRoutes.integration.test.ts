import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deriveActionTokenSecret, signActionToken } from '#generic/actionToken.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { recordExternalSaleAndFanout } from '#listings';
import { createTenantAlertLinks } from '#product/actionTokens.js';
import { createTestDb, insertTestItem, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp, runWorkerTick } from '../src/worker.js';
import { loadActionTokenSecret } from '../src/workerSecrets.js';

const ACTION_SECRET = deriveActionTokenSecret(Buffer.alloc(32, 0x55));
const APP_URL = 'https://resale.homelab.tailnet';

describe('apps/worker — Signed ntfy Quick-Actions & Notification Test Integration', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('executes 1-tap signed reservation.release with replay protection and rejects invalid/expired tokens', async () => {
    let itemId = '';
    await ctx.asTenant(ctx.tenantA, async (tx) => {
      itemId = await insertTestItem(tx, {
        category: 'music_gear',
        title: 'Roland Juno-106',
        status: 'Listed',
        listingPriceCents: 120000,
      });
    });

    const alerts = new InMemoryAlertSink();
    const app = await createOperatorApiApp(ctx.pool, {
      loggerEnabled: false,
      internalProxySecret: 'proxy-secret-xyz',
      actionTokenSecret: ACTION_SECRET,
      alertSink: alerts,
      ntfyTopic: 'homelab-resale',
      appPublicUrl: APP_URL,
    });

    try {
      // Create local pickup hold via authenticated operator endpoint
      const holdRes = await app.inject({
        method: 'POST',
        url: '/api/reservations/local-pickup',
        headers: {
          'x-tenant-id': ctx.tenantA,
          'x-internal-proxy-secret': 'proxy-secret-xyz',
          'content-type': 'application/json',
        },
        payload: {
          itemId,
          channel: 'fb_marketplace',
          agreedPriceCents: 115000,
          buyerLabel: 'Local Buyer',
          holdMinutes: 60,
        },
      });
      expect(holdRes.statusCode).toBe(201);
      const { reservationId } = holdRes.json<{ reservationId: string }>();

      // Backdate expiry so worker tick emits ntfy alert with 1-tap signed release button
      await ctx.asTenant(ctx.tenantA, async (tx) => {
        await tx.query(
          `UPDATE negotiation.reservations SET expires_at = now() - interval '5 minutes' WHERE id = $1`,
          [reservationId],
        );
      });

      const tickSummary = await runWorkerTick(ctx.pool, alerts, undefined, {
        appPublicUrl: APP_URL,
        actionTokenSecret: ACTION_SECRET,
      });
      expect(tickSummary.expiredReservationsAlerted).toBe(1);
      expect(alerts.messages).toHaveLength(1);
      const alert = alerts.messages[0]!;
      expect(alert.clickUrl).toBe(`${APP_URL}/reservations/${reservationId}`);
      const httpBtn = alert.actions?.find((a) => a.action === 'http');
      expect(httpBtn).toBeDefined();
      expect(httpBtn?.clear).toBe(true);
      expect(httpBtn?.url).toBe(`${APP_URL}/api/actions`);
      const actionBody = JSON.parse(httpBtn!.body!) as { token: string };

      // Tap 1-tap action WITHOUT proxy secret or X-Tenant-Id (cryptographically verified!)
      const execRes = await app.inject({
        method: 'POST',
        url: '/api/actions',
        headers: { 'content-type': 'application/json' },
        payload: actionBody,
      });
      expect(execRes.statusCode).toBe(200);
      expect(execRes.json()).toMatchObject({
        action: 'reservation.release',
        resourceId: reservationId,
        status: 'executed',
      });

      // Verify item reverted to Listed under RLS
      await ctx.asTenant(ctx.tenantA, async (tx) => {
        const row = await tx.query<{ status: string }>(
          `SELECT status FROM inventory.items WHERE id = $1`,
          [itemId],
        );
        expect(row.rows[0]?.status).toBe('Listed');
      });

      // Replay of same token fails closed with 409 TOKEN_REPLAYED
      const replayRes = await app.inject({
        method: 'POST',
        url: '/api/actions',
        headers: { 'content-type': 'application/json' },
        payload: actionBody,
      });
      expect(replayRes.statusCode).toBe(409);
      expect(replayRes.json()).toMatchObject({ code: 'TOKEN_REPLAYED' });

      // Invalid/tampered token fails closed with 401
      const badRes = await app.inject({
        method: 'POST',
        url: '/api/actions',
        headers: { 'content-type': 'application/json' },
        payload: { token: 'v1.bad.sig' },
      });
      expect(badRes.statusCode).toBe(401);

      // Unsupported action kind rejected with 400
      const unsupportedToken = signActionToken(ACTION_SECRET, {
        tid: ctx.tenantA,
        act: 'item.delete',
        rid: reservationId,
      });
      const unsupRes = await app.inject({
        method: 'POST',
        url: '/api/actions',
        headers: { 'content-type': 'application/json' },
        payload: { token: unsupportedToken },
      });
      expect(unsupRes.statusCode).toBe(400);

      // Test notification endpoint succeeds and publishes to alertSink
      const testPush = await app.inject({
        method: 'POST',
        url: '/api/notifications/test',
        headers: {
          'x-tenant-id': ctx.tenantA,
          'x-internal-proxy-secret': 'proxy-secret-xyz',
        },
      });
      expect(testPush.statusCode).toBe(200);
      expect(testPush.json()).toEqual({ sent: true, topic: 'homelab-resale' });
      expect(alerts.messages).toHaveLength(2);
      expect(alerts.messages[1]?.clickUrl).toBe(`${APP_URL}/`);
    } finally {
      await app.close();
    }
  });

  it('executes 1-tap signed manual_task.complete from urgent delist alert and enforces cross-tenant RLS', async () => {
    let itemId = '';
    let fbListingId = '';
    const alerts = new InMemoryAlertSink();
    const links = createTenantAlertLinks(
      { appPublicUrl: APP_URL, actionTokenSecret: ACTION_SECRET },
      ctx.tenantA,
    );

    await ctx.asTenant(ctx.tenantA, async (tx) => {
      itemId = await insertTestItem(tx, {
        category: 'music_gear',
        title: 'Moog Sub 37',
        status: 'Listed',
        listingPriceCents: 130000,
      });
      await tx.query(
        `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
         VALUES ($1, 'ebay', 'api', 'active')`,
        [itemId],
      );
      const fbRes = await tx.query<{ id: string }>(
        `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status, external_url)
         VALUES ($1, 'fb_marketplace', 'assisted', 'active', 'https://facebook.com/item/123')
         RETURNING id`,
        [itemId],
      );
      fbListingId = fbRes.rows[0]!.id;

      const fanout = await recordExternalSaleAndFanout(
        tx,
        {
          itemId,
          winningChannel: 'ebay',
          salePriceCents: 130000,
          saleDate: '2026-12-01',
          externalOrderRef: 'EBAY-ORD-99',
        },
        alerts,
        links,
      );
      expect(fanout.outcome).toBe('sold_and_fanned_out');
      expect(fanout.assistedDelistTasks).toBe(1);
    });

    const delistAlert = alerts.messages[0]!;
    const markDoneBtn = delistAlert.actions?.find((a) => a.action === 'http');
    expect(markDoneBtn?.label).toBe('Mark fb_marketplace Delisted');
    const actionBody = JSON.parse(markDoneBtn!.body!) as { token: string };
    const taskId = delistAlert.clickUrl!.split('/tasks/')[1]!;

    const app = await createOperatorApiApp(ctx.pool, {
      loggerEnabled: false,
      actionTokenSecret: ACTION_SECRET,
    });
    try {
      // Cross-tenant token signed for tenantB cannot touch tenantA's manual task
      const crossTenantToken = signActionToken(ACTION_SECRET, {
        tid: ctx.tenantB,
        act: 'manual_task.complete',
        rid: taskId,
      });
      const crossRes = await app.inject({
        method: 'POST',
        url: '/api/actions',
        headers: { 'content-type': 'application/json' },
        payload: { token: crossTenantToken },
      });
      expect(crossRes.statusCode).toBe(404);

      // Legitimate 1-tap button completes and reconciles listing to delisted atomically
      const okRes = await app.inject({
        method: 'POST',
        url: '/api/actions',
        headers: { 'content-type': 'application/json' },
        payload: actionBody,
      });
      expect(okRes.statusCode).toBe(200);
      expect(okRes.json()).toMatchObject({
        action: 'manual_task.complete',
        resourceId: taskId,
        status: 'executed',
      });

      await ctx.asTenant(ctx.tenantA, async (tx) => {
        const listing = await tx.query<{ status: string }>(
          `SELECT status FROM listings.channel_listings WHERE id = $1`,
          [fbListingId],
        );
        expect(listing.rows[0]?.status).toBe('delisted');
      });
    } finally {
      await app.close();
    }
  });

  it('returns 503 when action secret or alertSink is unconfigured and 502 on ntfy failure', async () => {
    const failingSink = {
      async send() {
        throw new Error('ntfy rejected Bearer tk_secret_token_99');
      },
    };
    const app = await createOperatorApiApp(ctx.pool, {
      loggerEnabled: false,
      alertSink: failingSink,
    });
    try {
      const noSecret = await app.inject({
        method: 'POST',
        url: '/api/actions',
        headers: { 'content-type': 'application/json' },
        payload: { token: 'v1.a.b' },
      });
      expect(noSecret.statusCode).toBe(503);

      const failPush = await app.inject({
        method: 'POST',
        url: '/api/notifications/test',
        headers: { 'x-tenant-id': ctx.tenantA },
      });
      expect(failPush.statusCode).toBe(502);
      expect(failPush.body).not.toContain('tk_secret_token_99');
    } finally {
      await app.close();
    }
  });

  it('loads action token secret from explicit env or MASTER_KEY_FILE safely', async () => {
    const explicit = await loadActionTokenSecret({ explicitSecret: '0123456789abcdef' });
    expect(explicit?.toString('utf8')).toBe('0123456789abcdef');

    const missing = await loadActionTokenSecret({ masterKeyFile: '/nonexistent/master_key.hex' });
    expect(missing).toBeUndefined();

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resale-worker-sec-'));
    try {
      const keyPath = path.join(tmpDir, 'master_key.hex');
      const hex = 'ab'.repeat(32);
      await writeFile(keyPath, `${hex}\n`, 'utf8');
      const derived = await loadActionTokenSecret({ masterKeyFile: keyPath });
      expect(derived?.length).toBe(32);
      expect(derived?.equals(deriveActionTokenSecret(Buffer.from(hex, 'hex')))).toBe(true);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
