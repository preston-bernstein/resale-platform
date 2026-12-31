import { afterEach, beforeEach, expect, it } from 'vitest';
import { type DbClient, withTenantTx } from '#generic/db.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import {
  assertConnectionAllowed,
  assertPoshmarkRelistAllowed,
  assertPoshmarkShareAllowed,
  ChannelCooldownError,
  ConnectorGatingError,
  recordCircuitFailure,
  recordCircuitSuccess,
  recordPacingEvent,
} from '../src/index.js';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

async function seedPoshmarkAutomation(tx: DbClient) {
  const item = await tx.query<{ id: string }>(
    `INSERT INTO inventory.items (category, title) VALUES ('clothing', 'Jacket') RETURNING id`,
  );
  const poshConn = (
    await tx.query<{ id: string }>(
      `INSERT INTO channels.connections (channel, environment, execution_mode, status)
       VALUES ('poshmark', 'production', 'automated', 'active') RETURNING id`,
    )
  ).rows[0]!.id;
  return { itemId: item.rows[0]!.id, poshConn };
}

async function grantConsent(tx: DbClient, connectionId: string) {
  await tx.query(
    `INSERT INTO channels.automation_consents (connection_id, disclosure_version)
     VALUES ($1, 'v1.0')`,
    [connectionId],
  );
}

it('blocks automated mode without explicit consent and allows it once granted', async () => {
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const { poshConn } = await seedPoshmarkAutomation(tx);
      // Without explicit consent, automated mode MUST throw ConnectorGatingError('missing_consent')
      await expect(assertConnectionAllowed(tx, poshConn)).rejects.toThrow(ConnectorGatingError);

      await grantConsent(tx, poshConn);
      const allowed = await assertConnectionAllowed(tx, poshConn);
      expect(allowed.channel).toBe('poshmark');
    },
    { role: 'resale_app' },
  );
});

it('enforces the persistent Poshmark 60-day relist cooldown and the share cap', async () => {
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const { itemId, poshConn } = await seedPoshmarkAutomation(tx);
      await grantConsent(tx, poshConn);

      await recordPacingEvent(tx, poshConn, 'poshmark_delist', itemId);
      await expect(assertPoshmarkRelistAllowed(tx, poshConn, itemId)).rejects.toThrow(
        ChannelCooldownError,
      );

      // Share cap enforcement (tested with cap = 2)
      await recordPacingEvent(tx, poshConn, 'poshmark_share');
      await recordPacingEvent(tx, poshConn, 'poshmark_share');
      await expect(assertPoshmarkShareAllowed(tx, poshConn, 2)).rejects.toThrow(
        ChannelCooldownError,
      );
    },
    { role: 'resale_app' },
  );
});

it('opens the circuit breaker after 5 consecutive failures and closes it on success', async () => {
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const { poshConn } = await seedPoshmarkAutomation(tx);
      await grantConsent(tx, poshConn);

      for (let i = 0; i < 4; i++) {
        const r = await recordCircuitFailure(tx, poshConn, `503 error Bearer token_${i}`);
        expect(r.circuitState).toBe('closed');
      }
      const fifth = await recordCircuitFailure(tx, poshConn, '503 upstream down');
      expect(fifth.circuitState).toBe('open');
      await expect(assertConnectionAllowed(tx, poshConn)).rejects.toThrow(/circuit_open/);

      await recordCircuitSuccess(tx, poshConn);
      const recovered = await assertConnectionAllowed(tx, poshConn);
      expect(recovered.channel).toBe('poshmark');
    },
    { role: 'resale_app' },
  );
});
