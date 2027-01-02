import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import {
  asDispatcher,
  insertRow,
  probesWithoutRows,
  type RowProbes,
  rowQueryNames,
} from '#test/rowProbe.js';
import * as accounts from '../src/repo/accountEventRepo.js';
import * as credentials from '../src/repo/credentialRepo.js';
import * as connectors from '../src/repo/externalConnectorRepo.js';
import * as health from '../src/repo/healthRepo.js';
import * as operator from '../src/repo/operatorChannelRepo.js';
import * as pacing from '../src/repo/pacingRepo.js';
import * as auth from '../src/repo/tier1AuthRepo.js';
import * as webhooks from '../src/repo/webhookRepo.js';

const REPO_DIR = fileURLToPath(new URL('../src/repo', import.meta.url));

async function seedSealedRows(tx: DbClient, tenant: string, connectionId: string, full: boolean) {
  const secret = Buffer.from('cipher');
  const pathToken = `${randomUUID()}`;
  await insertRow(tx, 'channels.webhook_endpoints', {
    connection_id: connectionId,
    channel: 'ebay',
    path_token: pathToken,
    ...(full ? { verification_secret: 's' } : {}),
  });
  await insertRow(tx, 'channels.inbound_webhooks', {
    tenant_id: tenant,
    connection_id: connectionId,
    channel: 'ebay',
    external_event_id: randomUUID(),
    event_topic: 't',
    raw_payload: full ? '{"a":1}' : '{}',
  });
  const sealed = { channel: 'ebay', wrapped_dek: secret };
  await insertRow(tx, 'channels.app_credentials', { ...sealed, encrypted_payload: secret });
  await insertRow(tx, 'channels.external_connectors', {
    ...sealed,
    encrypted_secret: secret,
    endpoint_url: 'https://c.test',
  });
  const stateHash = (full ? 'b' : 'a').repeat(64);
  await insertRow(tx, 'channels.oauth_states', {
    ...sealed,
    state_hash: stateHash,
    callback_url: 'https://c.test/cb',
    encrypted_pkce: secret,
    expires_at: '2030-01-01T00:00:00Z',
  });
  return { pathToken, stateHash };
}

async function seed(tx: DbClient, tenant: string, full: boolean) {
  const secret = Buffer.from('cipher');
  const connectionId = await insertRow(tx, 'channels.connections', {
    channel: 'ebay',
    execution_mode: 'api',
    ...(full ? { external_account_id: 'acct', metadata_json: '{"a":1}' } : {}),
  });
  await insertRow(tx, 'channels.credentials', {
    connection_id: connectionId,
    auth_scheme: 'pat',
    encrypted_payload: secret,
    wrapped_dek: secret,
    ...(full ? { access_expires_at: '2030-01-01T00:00:00Z' } : {}),
  });
  await insertRow(tx, 'channels.connection_health', {
    connection_id: connectionId,
    ...(full ? { circuit_state: 'open', open_until: '2030-01-01T00:00:00Z', last_error: 'e' } : {}),
  });
  await insertRow(tx, 'channels.automation_consents', {
    connection_id: connectionId,
    disclosure_version: 'v1',
  });
  await insertRow(tx, 'channels.pacing_events', {
    connection_id: connectionId,
    action_kind: 'api_call',
  });
  await insertRow(tx, 'channels.account_events', {
    channel: 'ebay',
    account_action: 'test',
    state: 'failed',
    ...(full ? { flow_id: randomUUID(), code: 'INTERNAL', message: 'm' } : {}),
  });
  const { pathToken, stateHash } = await seedSealedRows(tx, tenant, connectionId, full);
  return { connectionId, pathToken, stateHash };
}

const probesFor = (ids: Awaited<ReturnType<typeof seed>>): RowProbes => {
  const { connectionId, pathToken, stateHash } = ids;
  const pace = { connectionId, actionKind: 'api_call' as const };
  return {
    listAccountEventRows: (tx) => accounts.listAccountEventRows(tx, 10),
    findCredentialEnvelopeRow: (tx) => credentials.findCredentialEnvelopeRow(tx, connectionId),
    listStaleKeyVersionRows: (tx) => credentials.listStaleKeyVersionRows(tx, 9),
    findExternalConnectorRow: (tx) => connectors.findExternalConnectorRow(tx, 'ebay'),
    listExternalConnectorRows: (tx) => connectors.listExternalConnectorRows(tx),
    findConnectionForGating: (tx) => health.findConnectionForGating(tx, connectionId),
    hasActiveAutomationConsent: (tx) => health.hasActiveAutomationConsent(tx, connectionId),
    lockConnectionHealth: (tx) => health.lockConnectionHealth(tx, connectionId),
    upsertCircuitFailure: (tx) => health.upsertCircuitFailure(tx, connectionId, 'e', 1),
    listChannelConnectionRows: (tx) => operator.listChannelConnectionRows(tx),
    upsertChannelConnectionRow: (tx) =>
      operator.upsertChannelConnectionRow(tx, { channel: 'reverb', executionMode: 'api' }),
    listQueuedInboundWebhookRows: (tx) =>
      asDispatcher(tx, () => operator.listQueuedInboundWebhookRows(tx, 10)),
    queryDegradedChannelCount: (tx) => operator.queryDegradedChannelCount(tx),
    findLatestPacingOccurrence: (tx) =>
      pacing.findLatestPacingOccurrence(tx, { ...pace, cooldownDays: 1 }),
    countPacingEventsInWindow: (tx) =>
      pacing.countPacingEventsInWindow(tx, { ...pace, windowHours: 1 }),
    findAppCredentialsRow: (tx) => auth.findAppCredentialsRow(tx, 'ebay', 'production'),
    listAppCredentialChannels: (tx) => auth.listAppCredentialChannels(tx),
    consumeOAuthStateRow: (tx) => auth.consumeOAuthStateRow(tx, stateHash),
    findChannelConnectionRow: (tx) => auth.findChannelConnectionRow(tx, 'ebay'),
    findActiveWebhookEndpoint: (tx) => webhooks.findActiveWebhookEndpoint(tx, pathToken, 'ebay'),
  };
};

describe('every channels query reads real rows through its schema', () => {
  let ctx: TestDbContext;
  beforeAll(async () => {
    ctx = await createTestDb();
  });
  afterAll(async () => {
    await ctx.pool.close();
  });

  it.each(['sparse', 'full'] as const)('parses %s rows', async (kind) => {
    const tenant = kind === 'sparse' ? ctx.tenantA : ctx.tenantB;
    const ids = await ctx.asTenant(tenant, (tx) => seed(tx, tenant, kind === 'full'));
    const probes = probesFor(ids);
    expect(Object.keys(probes).sort((a, b) => a.localeCompare(b))).toStrictEqual(
      rowQueryNames(REPO_DIR),
    );
    await expect(probesWithoutRows(ctx.pool, tenant, probes)).resolves.toStrictEqual([]);
  });
});
