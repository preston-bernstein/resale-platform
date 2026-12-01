import { describe, expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { recordExternalSaleAndFanout } from './delistFanout.js';
import { reconcileCompletedManualTask } from './manualTasks.js';
import { reconcileListingAgainstRemote } from './reconciler.js';
import { claimNextSyncJob, enqueueSyncJob, failOrRescheduleSyncJob } from './syncQueue.js';

function makeMockTx(): {
  tx: DbClient;
  calls: Array<{ sql: string; params: readonly unknown[] }>;
} {
  const calls: Array<{ sql: string; params: readonly unknown[] }> = [];
  const tx: DbClient = {
    async query(sql: string, params: readonly unknown[] = []) {
      calls.push({ sql, params });
      return { rows: [{ id: 'job-1' } as never], rowCount: 1 };
    },
  };
  return { tx, calls };
}

describe('domains/listings/reconciler', () => {
  const base = {
    channelListingId: '11111111-1111-4111-8111-111111111111',
    itemId: '22222222-2222-4222-8222-222222222222',
    channel: 'ebay' as const,
    desiredPriceCents: 5000,
  };

  it('enqueues priority-1 delist when local item is non-active but remote is still active', async () => {
    const { tx, calls } = makeMockTx();
    const res = await reconcileListingAgainstRemote(
      tx,
      {
        ...base,
        localItemStatus: 'Sold',
        localListingStatus: 'active',
        remote: { exists: true, status: 'active', priceCents: 5000 },
      },
      new InMemoryAlertSink(),
    );
    expect(res).toEqual({ action: 'enqueued_delist' });
    expect(
      calls.some((c) => c.sql.includes('SET status = $2') && c.params[1] === 'delist_pending'),
    ).toBe(true);
    expect(calls.some((c) => c.sql.includes('INSERT INTO listings.sync_jobs'))).toBe(true);
  });

  it('marks listing delisted when remote was externally ended or deleted', async () => {
    const { tx, calls } = makeMockTx();
    const res = await reconcileListingAgainstRemote(
      tx,
      {
        ...base,
        localItemStatus: 'Listed',
        localListingStatus: 'active',
        remote: { exists: false, status: 'ended', priceCents: null },
      },
      new InMemoryAlertSink(),
    );
    expect(res).toEqual({ action: 'marked_delisted' });
    expect(calls.some((c) => c.sql.includes("status = 'delisted'"))).toBe(true);
  });

  it('enqueues price reconciliation when active remote price drifts from desired price', async () => {
    const { tx, calls } = makeMockTx();
    const res = await reconcileListingAgainstRemote(
      tx,
      {
        ...base,
        localItemStatus: 'Listed',
        localListingStatus: 'active',
        remote: { exists: true, status: 'active', priceCents: 4200 },
      },
      new InMemoryAlertSink(),
    );
    expect(res).toEqual({ action: 'enqueued_price_fix' });
    expect(calls.some((c) => c.sql.includes('SET status = $2') && c.params[1] === 'stale')).toBe(
      true,
    );
  });

  it('stamps last_synced_at and returns in_sync when local and remote match', async () => {
    const { tx, calls } = makeMockTx();
    const res = await reconcileListingAgainstRemote(
      tx,
      {
        ...base,
        localItemStatus: 'Listed',
        localListingStatus: 'active',
        remote: { exists: true, status: 'active', priceCents: 5000 },
      },
      new InMemoryAlertSink(),
    );
    expect(res).toEqual({ action: 'in_sync' });
    expect(calls.some((c) => c.sql.includes('last_synced_at = now()'))).toBe(true);
  });

  it('enqueues delist when local item is non-active and remote listing is paused', async () => {
    const { tx } = makeMockTx();
    const res = await reconcileListingAgainstRemote(
      tx,
      {
        ...base,
        localItemStatus: 'Removed',
        localListingStatus: 'paused',
        remote: { exists: true, status: 'paused', priceCents: 5000 },
      },
      new InMemoryAlertSink(),
    );
    expect(res).toEqual({ action: 'enqueued_delist' });
  });

  it('validates sync queue inputs and records conflict when withdrawn item sells on channel other', async () => {
    const { tx } = makeMockTx();
    expect(() =>
      enqueueSyncJob(tx, {
        channelListingId: base.channelListingId,
        jobType: 'publish',
        idempotencyKey: '  ',
      }),
    ).toThrow(ValidationError);
    expect(() =>
      enqueueSyncJob(tx, {
        channelListingId: base.channelListingId,
        jobType: 'publish',
        priority: 0,
        idempotencyKey: 'k1',
      }),
    ).toThrow(ValidationError);
    await expect(claimNextSyncJob(tx, 0)).rejects.toThrow(ValidationError);
    await expect(
      failOrRescheduleSyncJob(tx, 1, 'err', { cooldownUntil: new Date('invalid') }),
    ).rejects.toThrow(ValidationError);
    await expect(
      recordExternalSaleAndFanout(
        tx,
        {
          itemId: base.itemId,
          winningChannel: 'other',
          salePriceCents: 1000,
          saleDate: '2026-11-30',
          externalOrderRef: '   ',
        },
        new InMemoryAlertSink(),
      ),
    ).rejects.toThrow(ValidationError);

    const withdrawnCalls: string[] = [];
    const withdrawnTx: DbClient = {
      async query(sql: string) {
        withdrawnCalls.push(sql);
        if (sql.includes('FROM inventory.items')) {
          return {
            rows: [
              {
                id: base.itemId,
                title: 'Withdrawn Item',
                status: 'Donated',
                sale_platform: null,
              } as never,
            ],
            rowCount: 1,
          };
        }
        return { rows: [] as never[], rowCount: 0 };
      },
    };
    const alerts = new InMemoryAlertSink();
    const res = await recordExternalSaleAndFanout(
      withdrawnTx,
      {
        itemId: base.itemId,
        winningChannel: 'other',
        salePriceCents: 1000,
        saleDate: '2026-11-30',
        externalOrderRef: 'ORD-OTHER-1',
      },
      alerts,
    );
    expect(res.outcome).toBe('conflict_double_sale');
    expect(withdrawnCalls.some((s) => s.includes('INSERT INTO listings.sale_conflicts'))).toBe(
      true,
    );
    expect(alerts.messages).toHaveLength(1);
  });

  it('reconciles stale manual tasks accurately across publish-on-withdrawn and non-publish tasks', async () => {
    const makeManualTx = (
      taskType: 'publish' | 'update_price',
      itemStatus: string,
      listingStatus: string,
      submittedUrl: string | null = null,
    ) => {
      const sqls: string[] = [];
      const tx: DbClient = {
        async query(sql: string) {
          sqls.push(sql);
          if (sql.includes('FROM listings.manual_tasks')) {
            return {
              rows: [
                {
                  id: 't1',
                  channel_listing_id: base.channelListingId,
                  task_type: taskType,
                  submitted_external_url: submittedUrl,
                  status: 'completed',
                  reconciled_at: null,
                } as never,
              ],
              rowCount: 1,
            };
          }
          if (sql.includes('FROM listings.channel_listings')) {
            return {
              rows: [{ listing_status: listingStatus, item_status: itemStatus } as never],
              rowCount: 1,
            };
          }
          return { rows: [] as never[], rowCount: 1 };
        },
      };
      return { tx, sqls };
    };

    const stalePub = makeManualTx('publish', 'Removed', 'draft', 'HTTPS://example.com/item/1');
    const pubRes = await reconcileCompletedManualTask(stalePub.tx, 't1');
    expect(pubRes).toEqual({ reconciled: true, newListingStatus: 'delist_pending' });
    expect(stalePub.sqls.some((s) => s.includes('INSERT INTO listings.manual_tasks'))).toBe(true);

    const staleUpdate = makeManualTx('update_price', 'Sold', 'sold_here');
    const updRes = await reconcileCompletedManualTask(staleUpdate.tx, 't1');
    expect(updRes).toEqual({ reconciled: true, newListingStatus: 'sold_here' });
    expect(staleUpdate.sqls.some((s) => s.includes('INSERT INTO listings.manual_tasks'))).toBe(
      false,
    );
  });
});
