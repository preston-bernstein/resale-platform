import crypto from 'node:crypto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { withRoleTx, withTenantTx } from '#generic/db.js';
import { createKeyRing } from '#generic/security/crypto.js';
import type { ChannelId } from '#product/coreTypes.js';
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

const SECRET = 'whsec_test_connector_999999';

function connectorStore(channel: ChannelId) {
  return { pool: ctx.pool, keyRing, tenantId: ctx.tenantA, channel };
}

function signingStubFetch(state: { verified: boolean }): typeof fetch {
  return (_input, init) => {
    const headers = new Headers(init?.headers);
    const ts = headers.get('x-resale-timestamp') ?? '';
    const sig = headers.get('x-resale-signature-256') ?? '';
    const body = typeof init?.body === 'string' ? init.body : '';
    const expected = `sha256=${crypto.createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex')}`;
    state.verified = sig === expected;
    const parsed = JSON.parse(body) as { action: string };
    if (parsed.action === 'create_listing') {
      return Promise.resolve(
        new Response(
          JSON.stringify({ externalListingId: 'ext-42', externalUrl: 'https://example.test/42' }),
          { status: 200 },
        ),
      );
    }
    if (parsed.action === 'get_remote_state') {
      return Promise.resolve(
        new Response(JSON.stringify({ exists: true, status: 'active', priceCents: 4500 }), {
          status: 200,
        }),
      );
    }
    return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
  };
}

function poshmarkAdapter(fetchImpl: typeof fetch) {
  return createExternalWebhookAdapter({
    channel: 'poshmark',
    endpointUrl: 'http://127.0.0.1:9100/connector',
    signingSecret: SECRET,
    fetchImpl,
  });
}

it('signs outbound webhook calls with HMAC-SHA256 and runs ListingPort ops', async () => {
  const state = { verified: false };
  const adapter = poshmarkAdapter(signingStubFetch(state));

  const created = await adapter.listingPort!.createListing('', {
    itemId: 'item-1',
    title: 'Jacket',
    description: 'Clean',
    conditionLabel: 'Good',
    priceCents: 4500,
    photoKeys: [],
  });
  expect(state.verified).toBe(true);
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
});

it('maps a 404 from the connector to not_found', async () => {
  const failingAdapter = poshmarkAdapter(() =>
    Promise.resolve(new Response('not found', { status: 404 })),
  );
  expect(await failingAdapter.listingPort!.delist('', 'missing')).toEqual({
    ok: false,
    reason: 'not_found',
  });
  expect((await failingAdapter.listingPort!.getRemoteState('', 'missing')).exists).toBe(false);
});

async function saveVintedConnector() {
  await saveExternalConnector({
    ...connectorStore('vinted'),
    endpointUrl: 'http://127.0.0.1:9100/vinted',
    signingSecret: SECRET,
  });
}

it('saves and loads a connector, and pings it on success and network failure', async () => {
  await saveVintedConnector();
  const loaded = await loadExternalWebhookAdapter(connectorStore('vinted'));
  expect(loaded?.capabilities.channel).toBe('vinted');

  const ping = await testExternalConnector({
    ...connectorStore('vinted'),
    fetchImpl: (_input, init) => {
      const body = (typeof init?.body === 'string' ? JSON.parse(init.body) : {}) as {
        action?: string;
      };
      expect(body.action).toBe('ping');
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    },
  });
  expect(ping).toMatchObject({ ok: true, channel: 'vinted', httpStatus: 200 });

  const failPing = await testExternalConnector({
    ...connectorStore('vinted'),
    fetchImpl: () => {
      return Promise.reject(new Error('ECONNREFUSED'));
    },
  });
  expect(failPing).toMatchObject({ ok: false, error: 'ECONNREFUSED' });
});

it('rejects non-http endpoints and deletes a connector cleanly', async () => {
  await saveVintedConnector();
  await expect(
    saveExternalConnector({
      ...connectorStore('vinted'),
      endpointUrl: 'ftp://bad.example/hook',
      signingSecret: SECRET,
    }),
  ).rejects.toThrow(/http or https/i);

  const removed = await deleteExternalConnector({
    pool: ctx.pool,
    tenantId: ctx.tenantA,
    channel: 'vinted',
  });
  expect(removed).toEqual({ channel: 'vinted', deleted: true });
  expect(await loadExternalWebhookAdapter(connectorStore('vinted'))).toBeNull();
});
