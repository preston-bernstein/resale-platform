import { describe, expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { reconcileListingAgainstRemote } from './reconciler.js';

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
});
