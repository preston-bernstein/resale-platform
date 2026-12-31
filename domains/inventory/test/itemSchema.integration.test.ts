import { afterEach, beforeEach, expect, it } from 'vitest';
import { type DbClient, withRoleTx, withTenantTx } from '#generic/db.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
import { transitionItemStatus } from '../src/index.js';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

const APP_ROLE = { role: 'resale_app' } as const;

async function insertItem(tx: DbClient, category: string, title: string, priceCents: number) {
  const res = await tx.query<{ id: string }>(
    `INSERT INTO inventory.items (category, title, listing_price_cents)
     VALUES ($1, $2, $3) RETURNING id`,
    [category, title, priceCents],
  );
  return res.rows[0]!.id;
}

async function expectBookInsertAndWrongSatelliteRejected(tx: DbClient) {
  const book = await tx.query<{ id: string }>(
    `INSERT INTO inventory.items (category, title, listing_price_cents, floor_price_cents, auto_accept_price_cents)
     VALUES ('book', 'Dune 1st Edition', 10000, 7500, 9000) RETURNING id`,
  );
  await tx.query(
    `INSERT INTO inventory.book_details (item_id, isbn, author, publisher, condition)
     VALUES ($1, '9780441172719', 'Frank Herbert', 'Chilton', 'Very Good')`,
    [book.rows[0]!.id],
  );

  // Wrong satellite category MUST fail
  await expectSqlReject(
    tx,
    () =>
      tx.query(
        `INSERT INTO inventory.music_gear_details (item_id, make, model, condition)
         VALUES ($1, 'Fender', 'Strat', 'Excellent')`,
        [book.rows[0]!.id],
      ),
    /requires items\.category = music_gear/,
  );
}

async function insertClothingLinkedToVocab(tx: DbClient) {
  const nike = await tx.query<{ id: string }>(
    `SELECT id FROM inventory.vocab_terms WHERE kind = 'brand' AND canonical_name = 'nike'`,
  );
  expect(nike.rows).toHaveLength(1);
  const shirtId = await insertItem(tx, 'clothing', 'Vintage Nike Windbreaker', 4500);
  await tx.query(
    `INSERT INTO inventory.clothing_details (item_id, brand, brand_id, size_label, pit_to_pit_in, condition)
     VALUES ($1, 'Nike', $2, 'XL', 24.5, 'EUC')`,
    [shirtId, nike.rows[0]!.id],
  );
}

async function insertElectronicsMusicAndGear(tx: DbClient) {
  // Electronics (0% battery / 0 cycles allowed)
  const laptopId = await insertItem(tx, 'electronics', 'ThinkPad X1 Carbon', 40000);
  await tx.query(
    `INSERT INTO inventory.electronics_details (item_id, brand, model, ram_gb, battery_health_pct, battery_cycle_count, condition)
     VALUES ($1, 'Lenovo', 'X1 Carbon Gen 9', 16, 0, 0, 'Good')`,
    [laptopId],
  );

  // Music Media (Discogs Goldmine 1:1)
  const vinylId = await insertItem(tx, 'music_media', 'Kind of Blue 1959 Mono', 25000);
  await tx.query(
    `INSERT INTO inventory.music_media_details (item_id, discogs_release_id, artist, release_title, format, condition, sleeve_condition)
     VALUES ($1, 123456, 'Miles Davis', 'Kind of Blue', 'LP', 'VG+', 'VG')`,
    [vinylId],
  );

  // Music Gear (Reverb 1:1)
  const synthId = await insertItem(tx, 'music_gear', 'Roland Juno-106', 180000);
  await tx.query(
    `INSERT INTO inventory.music_gear_details (item_id, make, model, year_or_era, includes_case, condition)
     VALUES ($1, 'Roland', 'Juno-106', '1984', true, 'Very Good')`,
    [synthId],
  );
}

async function expectGeneralJsonbSearch(tx: DbClient) {
  const lampId = await insertItem(tx, 'general', 'Mid-Century Brass Lamp', 8500);
  await tx.query(
    `INSERT INTO inventory.general_details (item_id, era_or_year, attributes_json, condition)
     VALUES ($1, '1960s', '{"wattage": 60, "shade_included": true}'::jsonb, 'Good')`,
    [lampId],
  );

  const foundJson = await tx.query<{ item_id: string }>(
    `SELECT item_id FROM inventory.general_details WHERE attributes_json @> '{"shade_included": true}'`,
  );
  expect(foundJson.rows[0]?.item_id).toBe(lampId);
}

it('supports all 6 category satellites, category-match enforcement, and GIN JSONB search', async () => {
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      await expectBookInsertAndWrongSatelliteRejected(tx);
      await insertClothingLinkedToVocab(tx);
      await insertElectronicsMusicAndGear(tx);
      await expectGeneralJsonbSearch(tx);
    },
    APP_ROLE,
  );
});

async function createItemWithPriceInvariants(tx: DbClient): Promise<string> {
  // Price ordering invariant: floor > listing_price MUST fail
  await expectSqlReject(tx, () =>
    tx.query(
      `INSERT INTO inventory.items (category, title, listing_price_cents, floor_price_cents)
       VALUES ('general', 'Bad Price', 5000, 6000)`,
    ),
  );

  const created = await tx.query<{ id: string }>(
    `INSERT INTO inventory.items (category, title, acquisition_cost_cents, listing_price_cents, floor_price_cents, auto_accept_price_cents)
     VALUES ('music_gear', 'Boss CE-2 Chorus', 8000, 22000, 17000, 20000) RETURNING id`,
  );
  const itemId = created.rows[0]!.id;

  // Category is immutable
  await expectSqlReject(
    tx,
    () => tx.query(`UPDATE inventory.items SET category = 'general' WHERE id = $1`, [itemId]),
    /category is immutable/,
  );

  // Unlisted -> Sold directly is forbidden
  await expectSqlReject(
    tx,
    () =>
      tx.query(
        `UPDATE inventory.items SET status = 'Sold', sale_price_cents = 20000, sale_platform = 'reverb', sale_date = CURRENT_DATE WHERE id = $1`,
        [itemId],
      ),
    /not permitted/,
  );
  return itemId;
}

async function walkToSold(tx: DbClient, itemId: string) {
  const r1 = await transitionItemStatus(tx, { itemId, from: ['Unlisted'], to: 'Listed' });
  expect(r1).toEqual({ updated: true });

  // Update price -> automatically logs to price_history & outbox
  await tx.query(
    `UPDATE inventory.items SET listing_price_cents = 21000, floor_price_cents = 16500 WHERE id = $1`,
    [itemId],
  );

  const r2 = await transitionItemStatus(tx, { itemId, from: ['Listed'], to: 'Sale Pending' });
  expect(r2).toEqual({ updated: true });

  // 'Reverb' fails FK to core.channels ('reverb')
  await expectSqlReject(tx, () =>
    tx.query(
      `UPDATE inventory.items SET status = 'Sold', sale_price_cents = 19500, sale_platform = 'Reverb', sale_date = CURRENT_DATE WHERE id = $1`,
      [itemId],
    ),
  );

  const r3 = await transitionItemStatus(tx, {
    itemId,
    from: ['Sale Pending'],
    to: 'Sold',
    sale: { salePriceCents: 19500, salePlatform: 'reverb', saleDate: '2026-11-30' },
  });
  expect(r3).toEqual({ updated: true });
}

async function expectSoldImmutableWithAudit(tx: DbClient, itemId: string) {
  // Sold financial fields are immutable once Sold
  await expectSqlReject(
    tx,
    () => tx.query(`UPDATE inventory.items SET sale_price_cents = 15000 WHERE id = $1`, [itemId]),
    /immutable once Sold/,
  );

  const hist = await tx.query<{ field_name: string; previous_cents: number; new_cents: number }>(
    `SELECT field_name, previous_cents, new_cents FROM inventory.price_history WHERE item_id = $1 ORDER BY field_name`,
    [itemId],
  );
  expect(hist.rows).toEqual([
    { field_name: 'floor_price_cents', previous_cents: 17000, new_cents: 16500 },
    { field_name: 'listing_price_cents', previous_cents: 22000, new_cents: 21000 },
  ]);

  // Direct INSERT into outbox_events blocked
  await expectSqlReject(
    tx,
    () =>
      tx.query(
        `INSERT INTO inventory.outbox_events (tenant_id, aggregate_id, event_type, payload)
         VALUES ($1, $2, 'item.sold', '{}'::jsonb)`,
        [ctx.tenantA, itemId],
      ),
    /permission denied/,
  );

  const events = await tx.query<{ event_type: string }>(
    `SELECT event_type FROM inventory.outbox_events WHERE aggregate_id = $1 ORDER BY id ASC`,
    [itemId],
  );
  expect(events.rows.map((r) => r.event_type)).toEqual([
    'item.created',
    'item.listed',
    'item.price_bounds_changed',
    'item.sale_pending',
    'item.sold',
  ]);
}

it('enforces lifecycle transitions, price invariants, Sold immutability, price_history audit, and outbox events', async () => {
  let itemId = '';

  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      itemId = await createItemWithPriceInvariants(tx);
      await walkToSold(tx, itemId);
      await expectSoldImmutableWithAudit(tx, itemId);
    },
    APP_ROLE,
  );

  // Verify resale_worker_dispatcher sees outbox events without needing tenant GUC
  await withRoleTx(ctx.pool, 'resale_worker_dispatcher', async (tx) => {
    const rows = await tx.query<{ tenant_id: string; event_type: string }>(
      `SELECT tenant_id, event_type FROM inventory.outbox_events WHERE aggregate_id = $1 ORDER BY id`,
      [itemId],
    );
    expect(rows.rows.length).toBe(5);
    expect(rows.rows[0]!.tenant_id).toBe(ctx.tenantA);
  });
});
