import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withRoleTx, withTenantTx } from '#generic/db.js';
import { computeNetAfterFeesCents } from '#generic/money.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import type { CanonicalItem, ElectronicsDetails } from '#inventory';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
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

describe('Domain 2: Listings — Translation, Queue Leases, Delist Fan-Out & Manual Tasks', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('translates categories cleanly, strips private notes, preserves 0-values, and calculates net-parity fees', () => {
    const baseItem: CanonicalItem = {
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
    const details: ElectronicsDetails = {
      brand: 'Apple',
      model: 'MacBook Pro 14',
      ram_gb: 18,
      battery_health_pct: 100,
      battery_cycle_count: 0, // Must NOT be dropped by falsy check!
      condition: 'Excellent',
    };

    const clDraft = translateForChannel({
      item: baseItem,
      details,
      photos: [],
      channel: 'craigslist',
    });
    expect(clDraft.title.length).toBeLessThanOrEqual(70);
    expect(clDraft.description).toContain('Battery Cycles: 0');
    expect(clDraft.description).not.toContain('SECRET SOURCING NOTE');
    // Grapheme-safe truncation never splits UTF-16 surrogate pairs
    expect(truncateOnWordBoundary('Vintage 🎸🔥 Guitar', 10)).toBe('Vintage 🎸🔥');

    // Discogs rejects electronics
    expect(() =>
      translateForChannel({ item: baseItem, details, photos: [], channel: 'discogs' }),
    ).toThrow(/does not support category/);

    // Discogs accepts music_media with 1:1 Goldmine pass-through
    const vinylDraft = translateForChannel({
      item: { ...baseItem, category: 'music_media', title: 'Miles Davis - Kind of Blue' },
      details: {
        artist: 'Miles Davis',
        release_title: 'Kind of Blue',
        condition: 'VG+',
        sleeve_condition: 'VG',
      },
      photos: [],
      channel: 'discogs',
    });
    expect(vinylDraft.conditionLabel).toBe('VG+');

    // Fee-aware net parity: Poshmark 20% on $100 target net -> $125 gross -> $100 net
    const poshProfile = {
      ...DEFAULT_FEE_PROFILES.poshmark,
      pricingStrategy: 'net_parity' as const,
    };
    const poshDraft = translateForChannel({
      item: { ...baseItem, category: 'clothing', title: 'Patagonia Fleece' },
      details: { brand: 'Patagonia', size_label: 'L', condition: 'EUC' },
      photos: [],
      channel: 'poshmark',
      feeProfile: poshProfile,
    });
    expect(poshDraft.channelPriceCents).toBe(12500);
    expect(
      computeNetAfterFeesCents(poshDraft.channelPriceCents, poshProfile),
    ).toBeGreaterThanOrEqual(10000);
  });

  it('enforces priority=1 delist preemption, expired-lease reaping, cooldown rescheduling, and DLQ scrubbing', async () => {
    let listingA = '';
    let listingB = '';

    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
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
        listingA = l1.rows[0]!.id;
        listingB = l2.rows[0]!.id;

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
      },
      { role: 'resale_app' },
    );

    // Dispatcher claims priority=1 delist FIRST
    let claimedDelistId = 0;
    await withRoleTx(ctx.pool, 'resale_worker_dispatcher', async (tx) => {
      const first = await claimNextSyncJob(tx, 60);
      expect(first?.job_type).toBe('delist');
      expect(first?.channel_listing_id).toBe(listingB);
      claimedDelistId = first!.id;

      // Simulate crashed worker lease expiry on listingB + enqueue second job on listingB
      await tx.query(
        `UPDATE listings.sync_jobs SET locked_until = now() - interval '10 seconds' WHERE id = $1`,
        [claimedDelistId],
      );
      // Next claim reaps expired lease cleanly and re-claims it
      const reclaimed = await claimNextSyncJob(tx, 60);
      expect(reclaimed?.id).toBe(claimedDelistId);
      expect(reclaimed?.attempts).toBe(2);
    });

    // Cooldown rescheduling does NOT burn attempts; non-retryable moves to dead_letter with secrets scrubbed
    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        const res1 = await failOrRescheduleSyncJob(
          tx,
          claimedDelistId,
          'Rate limited Bearer super_secret_token_xyz',
          { cooldownUntil: new Date(Date.now() + 60_000) },
        );
        expect(res1).toBe('pending');
        const row1 = await tx.query<{ attempts: number; last_error: string }>(
          `SELECT attempts, last_error FROM listings.sync_jobs WHERE id = $1`,
          [claimedDelistId],
        );
        expect(row1.rows[0]!.attempts).toBe(1);
        expect(row1.rows[0]!.last_error).not.toContain('super_secret_token_xyz');
        expect(row1.rows[0]!.last_error).toContain('[REDACTED]');

        const res2 = await failOrRescheduleSyncJob(tx, claimedDelistId, 'Unsupported category', {
          retryable: false,
        });
        expect(res2).toBe('dead_letter');
      },
      { role: 'resale_app' },
    );

    // Claim remaining publish job & complete it
    await withRoleTx(ctx.pool, 'resale_worker_dispatcher', async (tx) => {
      const next = await claimNextSyncJob(tx, 60);
      expect(next?.job_type).toBe('publish');
      expect(next?.channel_listing_id).toBe(listingA);
      await completeSyncJob(tx, next!.id, 'completed');
    });
  });

  it('fans out API delists + urgent ntfy alerts on sale, catches double-sale conflicts, and heals drift', async () => {
    const alerts = new InMemoryAlertSink();
    let itemId = '';
    let ebayListingId = '';
    let reverbListingId = '';
    let fbListingId = '';

    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        const item = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, status, listing_price_cents)
           VALUES ('music_gear', 'Moog Matriarch', 'Listed', 160000) RETURNING id`,
        );
        itemId = item.rows[0]!.id;

        ebayListingId = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status, external_listing_id, channel_price_cents)
             VALUES ($1, 'ebay', 'api', 'active', 'EBAY-999', 160000) RETURNING id`,
            [itemId],
          )
        ).rows[0]!.id;

        reverbListingId = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status, external_listing_id, channel_price_cents)
             VALUES ($1, 'reverb', 'api', 'active', 'REV-888', 160000) RETURNING id`,
            [itemId],
          )
        ).rows[0]!.id;

        fbListingId = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status, external_url, channel_price_cents)
             VALUES ($1, 'fb_marketplace', 'assisted', 'active', 'https://facebook.com/marketplace/item/123', 150000) RETURNING id`,
            [itemId],
          )
        ).rows[0]!.id;

        // First test level-triggered price drift detection before sale
        const drift = await reconcileListingAgainstRemote(
          tx,
          {
            channelListingId: ebayListingId,
            itemId,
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
          {
            itemId,
            winningChannel: 'reverb',
            salePriceCents: 155000,
            saleDate: '2026-11-30',
            externalOrderRef: 'REV-ORD-1',
          },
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

        // Conflicting eBay sale arrives 2 seconds later -> MUST NOT overwrite Reverb sale; records conflict!
        const conflict = await recordExternalSaleAndFanout(
          tx,
          {
            itemId,
            winningChannel: 'ebay',
            salePriceCents: 160000,
            saleDate: '2026-11-30',
            externalOrderRef: 'EBAY-ORD-2',
          },
          alerts,
        );
        expect(conflict.outcome).toBe('conflict_double_sale');
        const conflicts = await tx.query(
          `SELECT winning_channel, conflicting_channel FROM listings.sale_conflicts WHERE item_id = $1`,
          [itemId],
        );
        expect(conflicts.rows).toEqual([
          { winning_channel: 'reverb', conflicting_channel: 'ebay' },
        ]);
      },
      { role: 'resale_app' },
    );

    // Confirm narrow NocoDB permissions on manual_tasks + summary view RLS isolation
    let fbTaskId = '';
    await withRoleTx(ctx.pool, 'nocodb_tenant_alice', async (tx) => {
      // Alice sees her item in security_invoker summary view
      const summary = await tx.query(
        `SELECT channel, listing_status FROM listings.item_channel_summary_view WHERE item_id = $1 ORDER BY channel`,
        [itemId],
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
            reverbListingId,
          ]),
        /permission denied/,
      );

      // Alice CAN confirm her manual_task in NocoDB (column-scoped UPDATE), CANNOT touch reconciled_at
      const task = await tx.query<{ id: string }>(
        `SELECT id FROM listings.manual_tasks WHERE channel_listing_id = $1 AND task_type = 'delist'`,
        [fbListingId],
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
});
