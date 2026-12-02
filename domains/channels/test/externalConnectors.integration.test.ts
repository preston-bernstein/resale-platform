import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKeyRing } from '#generic/crypto.js';
import { withRoleTx, withTenantTx } from '#generic/db.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
import {
  createExternalWebhookAdapter,
  deleteExternalConnector,
  listExternalConnectorSummaries,
  loadExternalWebhookAdapter,
  saveExternalConnector,
  testExternalConnector,
} from '../src/index.js';

const KEY_V1 = '5555555555555555555555555555555555555555555555555555555555555555';

describe('Domain 4: Standards-Based Signed External Webhook Connector Port', () => {
  let ctx: TestDbContext;
  const keyRing = createKeyRing({ 1: KEY_V1 }, 1);

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('enforces FORCE RLS and least-privilege grants on channels.external_connectors', async () => {
    const saved = await saveExternalConnector({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'depop',
      endpointUrl: 'http://127.0.0.1:9000/hooks/depop',
      signingSecret: 'whsec_depop_bridge_123456',
    });
    expect(saved).toMatchObject({
      channel: 'depop',
      endpointUrl: 'http://127.0.0.1:9000/hooks/depop',
      isEnabled: true,
      hasSigningSecret: true,
    });

    for (const forbiddenRole of [
      'nocodb_tenant_alice',
      'resale_worker_dispatcher',
      'webhook_ingestor',
    ]) {
      await withRoleTx(ctx.pool, forbiddenRole, async (tx) => {
        await expectSqlReject(
          tx,
          () => tx.query('SELECT * FROM channels.external_connectors'),
          /permission denied/,
        );
      });
    }

    await withTenantTx(
      ctx.pool,
      ctx.tenantB,
      async (tx) => {
        const list = await listExternalConnectorSummaries(tx);
        expect(list).toHaveLength(0);
      },
      { role: 'resale_app' },
    );
  });

  it('signs outbound webhook calls with HMAC-SHA256, runs ListingPort ops, tests ping, and deletes cleanly', async () => {
    const secret = 'whsec_test_connector_999999';
    let verifiedSig = false;
    const adapter = createExternalWebhookAdapter({
      channel: 'poshmark',
      endpointUrl: 'http://127.0.0.1:9100/connector',
      signingSecret: secret,
      fetchImpl: async (_input, init) => {
        const headers = new Headers(init?.headers);
        const ts = headers.get('x-resale-timestamp') ?? '';
        const sig = headers.get('x-resale-signature-256') ?? '';
        const body = typeof init?.body === 'string' ? init.body : '';
        const expected = `sha256=${crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex')}`;
        verifiedSig = sig === expected;
        const parsed = JSON.parse(body) as { action: string };
        if (parsed.action === 'create_listing') {
          return new Response(
            JSON.stringify({ externalListingId: 'ext-42', externalUrl: 'https://example.test/42' }),
            { status: 200 },
          );
        }
        if (parsed.action === 'get_remote_state') {
          return new Response(
            JSON.stringify({ exists: true, status: 'active', priceCents: 4500 }),
            {
              status: 200,
            },
          );
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });

    const created = await adapter.listingPort!.createListing('', {
      itemId: 'item-1',
      title: 'Jacket',
      description: 'Clean',
      conditionLabel: 'Good',
      priceCents: 4500,
      photoKeys: [],
    });
    expect(verifiedSig).toBe(true);
    expect(created).toEqual({
      externalListingId: 'ext-42',
      externalUrl: 'https://example.test/42',
    });

    const remote = await adapter.listingPort!.getRemoteState('', 'ext-42');
    expect(remote).toEqual({ exists: true, status: 'active', priceCents: 4500 });
    expect(await adapter.listingPort!.updateListing('', 'ext-42', { priceCents: 4200 })).toEqual({
      ok: true,
    });
    expect(await adapter.listingPort!.pauseListing('', 'ext-42')).toEqual({ ok: true });
    expect(await adapter.listingPort!.resumeListing('', 'ext-42')).toEqual({ ok: true });
    expect(await adapter.listingPort!.delist('', 'ext-42')).toEqual({ ok: true });

    // 404 / error handling on adapter
    const failingAdapter = createExternalWebhookAdapter({
      channel: 'poshmark',
      endpointUrl: 'http://127.0.0.1:9100/connector',
      signingSecret: secret,
      fetchImpl: async () => new Response('not found', { status: 404 }),
    });
    expect(await failingAdapter.listingPort!.delist('', 'missing')).toEqual({
      ok: false,
      reason: 'not_found',
    });
    expect((await failingAdapter.listingPort!.getRemoteState('', 'missing')).exists).toBe(false);

    // Save + loadExternalWebhookAdapter + ping test (success & network failure) + delete
    await saveExternalConnector({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'vinted',
      endpointUrl: 'http://127.0.0.1:9100/vinted',
      signingSecret: secret,
    });
    const loaded = await loadExternalWebhookAdapter({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'vinted',
    });
    expect(loaded?.capabilities.channel).toBe('vinted');

    const ping = await testExternalConnector({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'vinted',
      fetchImpl: async (_input, init) => {
        const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
        expect(body.action).toBe('ping');
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    expect(ping).toMatchObject({ ok: true, channel: 'vinted', httpStatus: 200 });

    const failPing = await testExternalConnector({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'vinted',
      fetchImpl: async () => {
        throw new Error('ECONNREFUSED');
      },
    });
    expect(failPing).toMatchObject({ ok: false, error: 'ECONNREFUSED' });

    await expect(
      saveExternalConnector({
        pool: ctx.pool,
        keyRing,
        tenantId: ctx.tenantA,
        channel: 'vinted',
        endpointUrl: 'ftp://bad.example/hook',
        signingSecret: secret,
      }),
    ).rejects.toThrow(/http or https/i);

    const removed = await deleteExternalConnector({
      pool: ctx.pool,
      tenantId: ctx.tenantA,
      channel: 'vinted',
    });
    expect(removed).toEqual({ channel: 'vinted', deleted: true });
    expect(
      await loadExternalWebhookAdapter({
        pool: ctx.pool,
        keyRing,
        tenantId: ctx.tenantA,
        channel: 'vinted',
      }),
    ).toBeNull();
  });
});
