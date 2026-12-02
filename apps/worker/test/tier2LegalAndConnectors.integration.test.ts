import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKeyRing } from '#generic/crypto.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { createTestDb, insertTestItem, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp } from '../src/worker.js';

const KEY_V1 = '6666666666666666666666666666666666666666666666666666666666666666';

describe('apps/worker — Tier-2 Legal Pathways (CSV Export, Email Sale Ingest) & External Connector Routes', () => {
  let ctx: TestDbContext;
  const keyRing = createKeyRing({ 1: KEY_V1 }, 1);

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('exports CSV, ingests sale notification email, and manages signed external connectors via HTTP', async () => {
    const alerts = new InMemoryAlertSink();
    const app = await createOperatorApiApp(ctx.pool, {
      loggerEnabled: false,
      alertSink: alerts,
      keyRing,
      fetchImpl: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    });
    const headers = { 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' };

    try {
      await ctx.asTenant(ctx.tenantA, async (tx) => {
        const id = await insertTestItem(tx, {
          category: 'clothing',
          title: 'Carhartt Detroit Jacket',
          status: 'Listed',
          listingPriceCents: 12000,
        });
        await tx.query(
          `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
           VALUES ($1, 'ebay', 'api', 'active')`,
          [id],
        );
      });

      // 1. Export CSV
      const csvRes = await app.inject({
        method: 'GET',
        url: '/api/listings/export.csv?format=poshmark&status=Listed',
        headers: { 'x-tenant-id': ctx.tenantA },
      });
      expect(csvRes.statusCode).toBe(200);
      expect(csvRes.headers['content-type']).toContain('text/csv');
      expect(csvRes.body).toContain('Carhartt Detroit Jacket');

      // 2. Email sale ingest
      const emailRes = await app.inject({
        method: 'POST',
        url: '/api/listings/email-sale-ingest',
        headers,
        payload: {
          messageId: '<posh-999@poshmark.com>',
          from: 'orders@poshmark.com',
          subject: 'Congrats! Your item sold: "Carhartt Detroit Jacket"',
          text: 'Order #PM-1001 for $115.00',
        },
      });
      expect(emailRes.statusCode).toBe(200);
      expect(emailRes.json()).toMatchObject({ status: 'sold_and_fanned_out' });

      // 3. Configure, list, test, and delete an external webhook connector
      const saveConn = await app.inject({
        method: 'PUT',
        url: '/api/channels/poshmark/connector',
        headers,
        payload: {
          endpointUrl: 'http://127.0.0.1:9999/hooks/poshmark',
          signingSecret: 'whsec_posh_local_12345',
        },
      });
      expect(saveConn.statusCode).toBe(200);
      expect(saveConn.body).not.toContain('whsec_posh_local_12345');

      const channels = await app.inject({ method: 'GET', url: '/api/channels', headers });
      const posh = channels
        .json<{
          channels: Array<{ id: string; externalConnector: { endpointUrl: string } | null }>;
        }>()
        .channels.find((c) => c.id === 'poshmark');
      expect(posh?.externalConnector?.endpointUrl).toBe('http://127.0.0.1:9999/hooks/poshmark');

      const pingRes = await app.inject({
        method: 'POST',
        url: '/api/channels/poshmark/connector/test',
        headers: { 'x-tenant-id': ctx.tenantA },
      });
      expect(pingRes.statusCode).toBe(200);
      expect(pingRes.json()).toMatchObject({ ok: true, httpStatus: 200 });

      const delRes = await app.inject({
        method: 'DELETE',
        url: '/api/channels/poshmark/connector',
        headers: { 'x-tenant-id': ctx.tenantA },
      });
      expect(delRes.statusCode).toBe(200);
      expect(delRes.json()).toMatchObject({ deleted: true });
    } finally {
      await app.close();
    }
  });
});
