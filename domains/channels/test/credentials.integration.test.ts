import { afterEach, beforeEach, expect, it } from 'vitest';
import { withRoleTx, withTenantTx } from '#generic/db.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { createKeyRing } from '#generic/security/crypto.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
import { ConnectorAuthRevokedError, OAuthCredentialManager } from '../src/index.js';

const KEY_V1 = '1111111111111111111111111111111111111111111111111111111111111111';
const KEY_V2 = '2222222222222222222222222222222222222222222222222222222222222222';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

async function seedEtsyConnection(): Promise<string> {
  return withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) =>
      (
        await tx.query<{ id: string }>(
          `INSERT INTO channels.connections (channel, environment, execution_mode, status)
           VALUES ('etsy', 'draft_only', 'api', 'active') RETURNING id`,
        )
      ).rows[0]!.id,
    { role: 'resale_app' },
  );
}

async function expectCredentialsTableForbidden() {
  // NocoDB, dispatcher, and webhook_ingestor have ZERO access to channels.credentials!
  for (const forbiddenRole of [
    'nocodb_tenant_alice',
    'resale_worker_dispatcher',
    'webhook_ingestor',
  ]) {
    await withRoleTx(ctx.pool, forbiddenRole, async (tx) => {
      await expectSqlReject(
        tx,
        () => tx.query(`SELECT * FROM channels.credentials`),
        /permission denied/,
      );
    });
  }
}

async function expectRefreshStormCollapsesToOne(mgr: OAuthCredentialManager, connId: string) {
  let refreshCalls = 0;
  const tokens = await Promise.all(
    Array.from({ length: 10 }, () =>
      mgr.getValidAccessToken({
        tenantId: ctx.tenantA,
        connectionId: connId,
        channel: 'etsy',
        refreshFn: async (rt) => {
          refreshCalls++;
          expect(rt).toBe('ref_1');
          await new Promise((r) => setTimeout(r, 25));
          return { accessToken: 'fresh_access_v2', refreshToken: 'ref_2', expiresInSeconds: 3600 };
        },
      }),
    ),
  );
  expect(refreshCalls).toBe(1);
  expect(new Set(tokens)).toEqual(new Set(['fresh_access_v2']));
}

async function expectInvalidGrantFlipsConnection(
  mgr: OAuthCredentialManager,
  connId: string,
  alerts: InMemoryAlertSink,
) {
  await expect(
    mgr.getValidAccessToken({
      tenantId: ctx.tenantA,
      connectionId: connId,
      channel: 'etsy',
      refreshAheadSeconds: 99999,
      refreshFn: () => {
        return Promise.reject(new Error('OAuth 400 invalid_grant: token family revoked'));
      },
    }),
  ).rejects.toThrow(ConnectorAuthRevokedError);

  expect(alerts.messages).toHaveLength(1);
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const st = await tx.query<{ status: string }>(
        `SELECT status FROM channels.connections WHERE id = $1`,
        [connId],
      );
      expect(st.rows[0]!.status).toBe('action_required');
    },
    { role: 'resale_app' },
  );
}

it('protects credentials via envelope encryption, KEK rotation, singleflight+CAS refresh storm, and invalid_grant recovery', async () => {
  const alerts = new InMemoryAlertSink();
  const connId = await seedEtsyConnection();
  const mgrV1 = new OAuthCredentialManager(ctx.pool, createKeyRing({ 1: KEY_V1 }, 1), alerts);

  // Store token expiring in 5 minutes (inside the 12-min / 80% refresh-ahead window!)
  await mgrV1.storeCredentials({
    tenantId: ctx.tenantA,
    connectionId: connId,
    authScheme: 'oauth2_pkce',
    payload: { accessToken: 'old_access', refreshToken: 'ref_1' },
    accessExpiresAt: new Date(Date.now() + 5 * 60_000),
  });

  await expectCredentialsTableForbidden();
  // Fire 10 CONCURRENT getValidAccessToken calls -> singleflight MUST collapse to EXACTLY 1 refresh!
  await expectRefreshStormCollapsesToOne(mgrV1, connId);

  // Zero-downtime Master Key (KEK) rotation from v1 -> v2
  const ringV2 = createKeyRing({ 1: KEY_V1, 2: KEY_V2 }, 2);
  const mgrV2 = new OAuthCredentialManager(ctx.pool, ringV2, alerts);
  expect(await mgrV2.rotateTenantDeks(ctx.tenantA)).toBe(1);

  // Decryption now works even after dropping KEY_V1!
  const ringOnlyV2 = createKeyRing({ 2: KEY_V2 }, 2);
  const mgrOnlyV2 = new OAuthCredentialManager(ctx.pool, ringOnlyV2, alerts);
  const readAfterRotate = await mgrOnlyV2.getValidAccessToken({
    tenantId: ctx.tenantA,
    connectionId: connId,
    channel: 'etsy',
  });
  expect(readAfterRotate).toBe('fresh_access_v2');

  // Graceful invalid_grant flips connection to action_required & fires ntfy alert
  await expectInvalidGrantFlipsConnection(mgrOnlyV2, connId, alerts);
});
