import { afterEach, beforeEach, expect, it } from 'vitest';
import { type DbClient, withRoleTx, withTenantTx } from '#generic/db.js';
import { unwrap } from '#generic/errors.js';
import { computeNetAfterFeesCents } from '#generic/money/money.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import type { CanonicalItem, ElectronicsDetails } from '#inventory';
import type { ChannelId } from '#product/coreTypes.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
import { errorOf } from '#test/resultError.js';
import {
  claimNextSyncJob,
  completeSyncJob,
  DEFAULT_FEE_PROFILES,
  enqueueSyncJob,
  failOrRescheduleSyncJob,
  reconcileCompletedManualTask,
  reconcileListingAgainstRemote,
  recordExternalSaleAndFanout,
  translateForChannel,
  truncateOnWordBoundary,
} from '../src/index.js';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

function buildBaseItem(): CanonicalItem {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    tenant_id: ctx.tenantA,
    internal_sku: 'TECH-01',
    category: 'electronics',
    title: 'Apple MacBook Pro 14 M3 Pro Space Black 18GB RAM 512GB SSD Mint Condition With Box',
    description: 'Clean laptop, tested and reset.',
    status: 'Listed',
    location_id: null,
    weight_oz: 64,
    length_in: null,
    width_in: null,
    height_in: null,
    acquisition_cost_cents: 90000,
    acquisition_date: '2026-10-01',
    listing_price_cents: 10000, // $100 target net when net_parity enabled
    floor_price_cents: 8000,
    auto_accept_price_cents: 9500,
    target_net_floor_cents: 8000,
    sale_price_cents: null,
    sale_platform: null,
    sale_date: null,
    notes: 'SECRET SOURCING NOTE: bought from neighbor Dave for cash',
  };
}

const MACBOOK_DETAILS: ElectronicsDetails = {
  brand: 'Apple',
  model: 'MacBook Pro 14',
  ram_gb: 18,
  battery_health_pct: 100,
  battery_cycle_count: 0, // Must NOT be dropped by falsy check!
  condition: 'Excellent',
};

it('translates for Craigslist, strips private notes, and preserves 0-values', () => {
  const clDraft = unwrap(
    translateForChannel({
      item: buildBaseItem(),
      details: MACBOOK_DETAILS,
      photos: [],
      channel: 'craigslist',
    }),
  );
  expect(clDraft.title.length).toBeLessThanOrEqual(70);
  expect(clDraft.description).toContain('Battery Cycles: 0');
  expect(clDraft.description).not.toContain('SECRET SOURCING NOTE');
  // Grapheme-safe truncation never splits UTF-16 surrogate pairs
  expect(truncateOnWordBoundary('Vintage 🎸🔥 Guitar', 10)).toBe('Vintage 🎸🔥');
});

it('rejects unsupported categories on Discogs and passes music_media Goldmine grades 1:1', () => {
  const item = buildBaseItem();
  expect(
    errorOf(translateForChannel({ item, details: MACBOOK_DETAILS, photos: [], channel: 'discogs' }))
      .message,
  ).toMatch(/does not support category/);

  const vinylDraft = unwrap(
    translateForChannel({
      item: { ...item, category: 'music_media', title: 'Miles Davis - Kind of Blue' },
      details: {
        artist: 'Miles Davis',
        release_title: 'Kind of Blue',
        condition: 'VG+',
        sleeve_condition: 'VG',
      },
      photos: [],
      channel: 'discogs',
    }),
  );
  expect(vinylDraft.conditionLabel).toBe('VG+');
});

it('prices Poshmark by net parity: 20% fee on a $100 target net gives $125 gross', () => {
  const poshProfile = {
    ...DEFAULT_FEE_PROFILES.poshmark,
    pricingStrategy: 'net_parity' as const,
  };
  const poshDraft = unwrap(
    translateForChannel({
      item: { ...buildBaseItem(), category: 'clothing', title: 'Patagonia Fleece' },
      details: { brand: 'Patagonia', size_label: 'L', condition: 'EUC' },
      photos: [],
      channel: 'poshmark',
      feeProfile: poshProfile,
    }),
  );
  expect(poshDraft.channelPriceCents).toBe(12500);
  expect(computeNetAfterFeesCents(poshDraft.channelPriceCents, poshProfile)).toBeGreaterThanOrEqual(
    10000,
  );
});

async function seedTelecasterListings(tx: DbClient) {
  const item = await tx.query<{ id: string }>(
    `INSERT INTO inventory.items (category, title, status, listing_price_cents)
     VALUES ('music_gear', 'Fender Telecaster', 'Listed', 90000) RETURNING id`,
  );
  const l1 = await tx.query<{ id: string }>(
    `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
     VALUES ($1, 'ebay', 'api', 'active') RETURNING id`,
    [item.rows[0]!.id],
  );
  const l2 = await tx.query<{ id: string }>(
    `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
     VALUES ($1, 'reverb', 'api', 'active') RETURNING id`,
    [item.rows[0]!.id],
  );
  return { listingA: l1.rows[0]!.id, listingB: l2.rows[0]!.id };
}

async function enqueuePublishThenUrgentDelist(tx: DbClient, listingA: string, listingB: string) {
  // Enqueue normal publish (priority 10) first, then urgent delist (priority 1)
  await enqueueSyncJob(tx, {
    channelListingId: listingA,
    jobType: 'publish',
    idempotencyKey: 'pub-1',
  });
  await enqueueSyncJob(tx, {
    channelListingId: listingB,
    jobType: 'delist',
    idempotencyKey: 'del-1',
  });
  // Duplicate idempotency key is a no-op
  const dup = await enqueueSyncJob(tx, {
    channelListingId: listingB,
    jobType: 'delist',
    idempotencyKey: 'del-1',
  });
  expect(dup.inserted).toBe(false);
}

async function claimDelistThenReapExpiredLease(listingB: string): Promise<number> {
  let claimedDelistId = 0;
  await withRoleTx(ctx.pool, 'resale_worker_dispatcher', async (tx) => {
    const first = await claimNextSyncJob(tx, 60);
    expect(first?.job_type).toBe('delist');
    expect(first?.channel_listing_id).toBe(listingB);
    claimedDelistId = first!.id;

    // Simulate crashed worker lease expiry on listingB
    await tx.query(
      `UPDATE listings.sync_jobs SET locked_until = now() - interval '10 seconds' WHERE id = $1`,
      [claimedDelistId],
    );
    // Next claim reaps expired lease cleanly and re-claims it
    const reclaimed = await claimNextSyncJob(tx, 60);
    expect(reclaimed?.id).toBe(claimedDelistId);
    expect(reclaimed?.attempts).toBe(2);
  });
  return claimedDelistId;
}

async function expectCooldownThenDeadLetter(tx: DbClient, jobId: number) {
  const res1 = await failOrRescheduleSyncJob(
    tx,
    jobId,
    'Rate limited Bearer super_secret_token_xyz',
    { cooldownUntil: new Date(Date.now() + 60_000) },
  );
  expect(res1).toBe('pending');
  const row1 = await tx.query<{ attempts: number; last_error: string }>(
    `SELECT attempts, last_error FROM listings.sync_jobs WHERE id = $1`,
    [jobId],
  );
  expect(row1.rows[0]!.attempts).toBe(1);
  expect(row1.rows[0]!.last_error).not.toContain('super_secret_token_xyz');
  expect(row1.rows[0]!.last_error).toContain('[REDACTED]');

  const res2 = await failOrRescheduleSyncJob(tx, jobId, 'Unsupported category', {
    retryable: false,
  });
  expect(res2).toBe('dead_letter');
}

it('enforces priority=1 delist preemption, expired-lease reaping, cooldown rescheduling, and DLQ scrubbing', async () => {
  const listings = await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const seeded = await seedTelecasterListings(tx);
      await enqueuePublishThenUrgentDelist(tx, seeded.listingA, seeded.listingB);
      return seeded;
    },
    { role: 'resale_app' },
  );

  const claimedDelistId = await claimDelistThenReapExpiredLease(listings.listingB);

  // Cooldown rescheduling does NOT burn attempts; non-retryable moves to dead_letter with secrets scrubbed
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    (tx) => expectCooldownThenDeadLetter(tx, claimedDelistId),
    { role: 'resale_app' },
  );

  // Claim remaining publish job & complete it
  await withRoleTx(ctx.pool, 'resale_worker_dispatcher', async (tx) => {
    const next = await claimNextSyncJob(tx, 60);
    expect(next?.job_type).toBe('publish');
    expect(next?.channel_listing_id).toBe(listings.listingA);
    await completeSyncJob(tx, next!.id, 'completed');
  });
});

interface MoogListings {
  itemId: string;
  ebayListingId: string;
  reverbListingId: string;
  fbListingId: string;
}

async function insertListing(tx: DbClient, sql: string, params: unknown[]): Promise<string> {
  return (await tx.query<{ id: string }>(sql, params)).rows[0]!.id;
}

async function seedMoogListings(tx: DbClient): Promise<MoogListings> {
  const item = await tx.query<{ id: string }>(
    `INSERT INTO inventory.items (category, title, status, listing_price_cents)
     VALUES ('music_gear', 'Moog Matriarch', 'Listed', 160000) RETURNING id`,
  );
  const itemId = item.rows[0]!.id;
  const ebayListingId = await insertListing(
    tx,
    `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status, external_listing_id, channel_price_cents)
     VALUES ($1, 'ebay', 'api', 'active', 'EBAY-999', 160000) RETURNING id`,
    [itemId],
  );
  const reverbListingId = await insertListing(
    tx,
    `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status, external_listing_id, channel_price_cents)
     VALUES ($1, 'reverb', 'api', 'active', 'REV-888', 160000) RETURNING id`,
    [itemId],
  );
  const fbListingId = await insertListing(
    tx,
    `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status, external_url, channel_price_cents)
     VALUES ($1, 'fb_marketplace', 'assisted', 'active', 'https://facebook.com/marketplace/item/123', 150000) RETURNING id`,
    [itemId],
  );
  return { itemId, ebayListingId, reverbListingId, fbListingId };
}

function saleInput(itemId: string, winningChannel: ChannelId, salePriceCents: number, ref: string) {
  return { itemId, winningChannel, salePriceCents, saleDate: '2026-11-30', externalOrderRef: ref };
}

async function expectDriftThenSaleFanout(
  tx: DbClient,
  ids: MoogListings,
  alerts: InMemoryAlertSink,
) {
  // First test level-triggered price drift detection before sale
  const drift = await reconcileListingAgainstRemote(
    tx,
    {
      channelListingId: ids.ebayListingId,
      itemId: ids.itemId,
      channel: 'ebay',
      localItemStatus: 'Listed',
      localListingStatus: 'active',
      desiredPriceCents: 160000,
      remote: { exists: true, status: 'active', priceCents: 155000 },
    },
    alerts,
  );
  expect(drift.action).toBe('enqueued_price_fix');

  // Reverb sale arrives -> atomic lock + API delist for eBay + urgent ntfy/manual_task for FB!
  const res = await recordExternalSaleAndFanout(
    tx,
    saleInput(ids.itemId, 'reverb', 155000, 'REV-ORD-1'),
    alerts,
  );
  expect(res).toEqual({
    outcome: 'sold_and_fanned_out',
    apiDelistQueued: 1,
    assistedDelistTasks: 1,
  });
  expect(alerts.messages).toHaveLength(1);
  expect(alerts.messages[0]!.priority).toBe('urgent');
  expect(alerts.messages[0]!.body).toContain('https://facebook.com/marketplace/item/123');
}

async function expectDoubleSaleConflict(tx: DbClient, itemId: string, alerts: InMemoryAlertSink) {
  // Conflicting eBay sale arrives 2 seconds later -> MUST NOT overwrite Reverb sale; records conflict!
  const conflict = await recordExternalSaleAndFanout(
    tx,
    saleInput(itemId, 'ebay', 160000, 'EBAY-ORD-2'),
    alerts,
  );
  expect(conflict.outcome).toBe('conflict_double_sale');
  const conflicts = await tx.query(
    `SELECT winning_channel, conflicting_channel FROM listings.sale_conflicts WHERE item_id = $1`,
    [itemId],
  );
  expect(conflicts.rows).toEqual([{ winning_channel: 'reverb', conflicting_channel: 'ebay' }]);
}

async function confirmManualTaskAsAlice(ids: MoogListings): Promise<string> {
  let fbTaskId = '';
  await withRoleTx(ctx.pool, 'nocodb_tenant_alice', async (tx) => {
    // Alice sees her item in security_invoker summary view
    const summary = await tx.query(
      `SELECT channel, listing_status FROM listings.item_channel_summary_view WHERE item_id = $1 ORDER BY channel`,
      [ids.itemId],
    );
    expect(summary.rows).toEqual([
      { channel: 'ebay', listing_status: 'delist_pending' },
      { channel: 'fb_marketplace', listing_status: 'delist_pending' },
      { channel: 'reverb', listing_status: 'sold_here' },
    ]);

    // Alice CANNOT directly update channel_listings
    await expectSqlReject(
      tx,
      () =>
        tx.query(`UPDATE listings.channel_listings SET status = 'delisted' WHERE id = $1`, [
          ids.reverbListingId,
        ]),
      /permission denied/,
    );

    // Alice CAN confirm her manual_task in NocoDB (column-scoped UPDATE), CANNOT touch reconciled_at
    const task = await tx.query<{ id: string }>(
      `SELECT id FROM listings.manual_tasks WHERE channel_listing_id = $1 AND task_type = 'delist'`,
      [ids.fbListingId],
    );
    fbTaskId = task.rows[0]!.id;
    await expectSqlReject(
      tx,
      () =>
        tx.query(`UPDATE listings.manual_tasks SET reconciled_at = now() WHERE id = $1`, [
          fbTaskId,
        ]),
      /permission denied/,
    );
    await tx.query(
      `UPDATE listings.manual_tasks SET status = 'completed', completed_at = now() WHERE id = $1`,
      [fbTaskId],
    );
  });
  return fbTaskId;
}

it('fans out API delists + urgent ntfy alerts on sale, catches double-sale conflicts, and heals drift', async () => {
  const alerts = new InMemoryAlertSink();
  const ids = await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const seeded = await seedMoogListings(tx);
      await expectDriftThenSaleFanout(tx, seeded, alerts);
      await expectDoubleSaleConflict(tx, seeded.itemId, alerts);
      return seeded;
    },
    { role: 'resale_app' },
  );

  const fbTaskId = await confirmManualTaskAsAlice(ids);

  // Bob sees 0 rows in summary view
  await withRoleTx(ctx.pool, 'nocodb_tenant_bob', async (tx) => {
    const bobView = await tx.query(`SELECT * FROM listings.item_channel_summary_view`);
    expect(bobView.rows).toHaveLength(0);
  });

  // Worker reconciles Alice's completed manual delist task -> flips fb_marketplace to delisted + stamps reconciled_at!
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const rec = await reconcileCompletedManualTask(tx, fbTaskId);
      expect(rec).toEqual({ reconciled: true, newListingStatus: 'delisted' });
      // Second call is idempotent no-op
      const rec2 = await reconcileCompletedManualTask(tx, fbTaskId);
      expect(rec2).toEqual({ reconciled: false });
    },
    { role: 'resale_app' },
  );
});
