import { afterEach, beforeEach, expect, it } from 'vitest';
import { type DbClient, withRoleTx } from '#generic/db.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

async function seedAliceViaNocoDb(): Promise<string> {
  let aliceItemId = '';
  await withRoleTx(ctx.pool, 'nocodb_tenant_alice', async (tx) => {
    const res = await tx.query<{ id: string; tenant_id: string }>(
      `INSERT INTO inventory.items (category, title, listing_price_cents)
       VALUES ('general', 'Alice Secret Synth', 50000) RETURNING id, tenant_id`,
    );
    aliceItemId = res.rows[0]!.id;
    expect(res.rows[0]!.tenant_id).toBe(ctx.tenantA);

    // Update triggers SECURITY DEFINER price_history + outbox cleanly even with no app.current_tenant_id GUC!
    await tx.query(`UPDATE inventory.items SET listing_price_cents = 48000 WHERE id = $1`, [
      aliceItemId,
    ]);

    // NocoDB cannot hard-DELETE items
    await expectSqlReject(
      tx,
      () => tx.query(`DELETE FROM inventory.items WHERE id = $1`, [aliceItemId]),
      /permission denied/,
    );

    const viewRows = await tx.query<{ listing_price_usd: string }>(
      `SELECT listing_price_usd FROM inventory.items_usd_view WHERE id = $1`,
      [aliceItemId],
    );
    expect(viewRows.rows[0]?.listing_price_usd).toBe('480.00');
    await expectLocationDeleteKeepsTenant(tx, aliceItemId);
  });
  return aliceItemId;
}

// Deleting a referenced location nulls ONLY location_id (never tenant_id!) via column-scoped ON DELETE SET NULL
async function expectLocationDeleteKeepsTenant(tx: DbClient, itemId: string) {
  const loc = await tx.query<{ id: string }>(
    `INSERT INTO inventory.locations (code, label) VALUES ('BIN-DEL-1', 'Temp Bin') RETURNING id`,
  );
  await tx.query(`UPDATE inventory.items SET location_id = $2 WHERE id = $1`, [
    itemId,
    loc.rows[0]!.id,
  ]);
  await tx.query(`DELETE FROM inventory.locations WHERE id = $1`, [loc.rows[0]!.id]);
  const afterLocDel = await tx.query<{ location_id: string | null; tenant_id: string }>(
    `SELECT location_id, tenant_id FROM inventory.items WHERE id = $1`,
    [itemId],
  );
  expect(afterLocDel.rows[0]).toEqual({ location_id: null, tenant_id: ctx.tenantA });
}

async function expectBobCannotReachAlice(tx: DbClient, aliceItemId: string) {
  // Attempt to spoof Alice's tenant_id via SET app.current_tenant_id — MUST BE IGNORED!
  await tx.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [ctx.tenantA]);

  // Mode 1: Direct table read returns 0 rows
  const readRes = await tx.query(`SELECT * FROM inventory.items WHERE id = $1`, [aliceItemId]);
  expect(readRes.rows).toHaveLength(0);

  // Mode 1b: security_invoker view read returns 0 rows
  const viewRes = await tx.query(`SELECT * FROM inventory.items_usd_view WHERE id = $1`, [
    aliceItemId,
  ]);
  expect(viewRes.rows).toHaveLength(0);

  // Mode 1c: Bob cannot enumerate Alice's role in core.tenant_db_roles
  const rolesRes = await tx.query(`SELECT db_role FROM core.tenant_db_roles`);
  expect(rolesRes.rows).toEqual([{ db_role: 'nocodb_tenant_bob' }]);

  // Mode 2: Cross-tenant update affects 0 rows
  const updRes = await tx.query(`UPDATE inventory.items SET title = 'Hacked' WHERE id = $1`, [
    aliceItemId,
  ]);
  expect(updRes.rowCount).toBe(0);

  // Mode 3: Cross-tenant composite FK child insert hard-fails (ghost reference blocked!)
  await expectSqlReject(tx, () =>
    tx.query(`INSERT INTO inventory.general_details (item_id, condition) VALUES ($1, 'Good')`, [
      aliceItemId,
    ]),
  );

  // Mode 4: seed_default_vocab cannot be invoked by non-migrator roles
  await expectSqlReject(
    tx,
    () => tx.query(`SELECT inventory.seed_default_vocab($1)`, [ctx.tenantA]),
    /permission denied/,
  );
}

it('passes 4-mode cross-tenant RLS intrusion suite (including NocoDB pinned roles & security_invoker views)', async () => {
  const aliceItemId = await seedAliceViaNocoDb();

  // Unregistered nocodb_tenant_group role MUST fail closed even if it sets app.current_tenant_id!
  await ctx.pool.exec(`CREATE ROLE nocodb_tenant_rogue NOLOGIN IN ROLE nocodb_tenant_group;`);
  await withRoleTx(ctx.pool, 'nocodb_tenant_rogue', async (tx) => {
    await tx.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [ctx.tenantA]);
    const leaked = await tx.query(`SELECT id FROM inventory.items`);
    expect(leaked.rows).toHaveLength(0);
  });

  await withRoleTx(ctx.pool, 'nocodb_tenant_bob', (tx) =>
    expectBobCannotReachAlice(tx, aliceItemId),
  );
});
