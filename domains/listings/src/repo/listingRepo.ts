import {
  type LockedSaleItemRow,
  lockedSaleItemRow,
  type SiblingListingRow,
  siblingListingRow,
} from './listingRows.js';

export type { LockedSaleItemRow, SiblingListingRow } from './listingRows.js';

import type { DbClient } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import { idRow, queryRow, queryRows } from '#product/dbRows.js';

export async function lockItemForSale(
  tx: DbClient,
  itemId: string,
): Promise<LockedSaleItemRow | null> {
  return queryRow(
    tx,
    lockedSaleItemRow,
    `SELECT id, title, status, sale_platform FROM inventory.items WHERE id = $1 FOR UPDATE`,
    [itemId],
  );
}

export async function insertSaleConflict(
  tx: DbClient,
  params: {
    itemId: string;
    winningChannel: ChannelId;
    conflictingChannel: ChannelId;
    conflictingOrderRef: string;
    details: Record<string, unknown>;
  },
): Promise<string> {
  const res = await queryRow(
    tx,
    idRow,
    `INSERT INTO listings.sale_conflicts (item_id, winning_channel, conflicting_channel, conflicting_order_ref, details)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      params.itemId,
      params.winningChannel,
      params.conflictingChannel,
      params.conflictingOrderRef,
      JSON.stringify(params.details),
    ],
  );
  return res?.id ?? '';
}

export async function cancelSupersededPendingWork(tx: DbClient, itemId: string): Promise<void> {
  await tx.query(
    `UPDATE listings.sync_jobs sj
     SET status = 'dead_letter', last_error = 'Superseded by item sale'
     FROM listings.channel_listings cl
     WHERE sj.channel_listing_id = cl.id AND cl.item_id = $1
       AND sj.status = 'pending' AND sj.job_type <> 'delist'`,
    [itemId],
  );
  await tx.query(
    `UPDATE listings.manual_tasks mt
     SET status = 'dismissed', reconciled_at = COALESCE(mt.reconciled_at, now())
     FROM listings.channel_listings cl
     WHERE mt.channel_listing_id = cl.id AND cl.item_id = $1
       AND mt.status = 'open' AND mt.task_type <> 'delist'`,
    [itemId],
  );
}

export async function findActiveSiblingListings(
  tx: DbClient,
  itemId: string,
  winningChannel: ChannelId,
): Promise<SiblingListingRow[]> {
  return queryRows(
    tx,
    siblingListingRow,
    `SELECT id, channel, execution_mode, external_url
     FROM listings.channel_listings
     WHERE item_id = $1 AND channel <> $2
       AND (
         status IN ('active','stale','paused','queued')
         OR (status = 'error' AND (external_listing_id IS NOT NULL OR external_url IS NOT NULL))
       )`,
    [itemId, winningChannel],
  );
}

export async function markListingSoldHere(
  tx: DbClient,
  itemId: string,
  channel: ChannelId,
): Promise<void> {
  await tx.query(
    `UPDATE listings.channel_listings SET status = 'sold_here', last_synced_at = now()
     WHERE item_id = $1 AND channel = $2`,
    [itemId, channel],
  );
}

export async function setListingStatus(
  tx: DbClient,
  channelListingId: string,
  status: 'delist_pending' | 'stale',
): Promise<void> {
  await tx.query(`UPDATE listings.channel_listings SET status = $2 WHERE id = $1`, [
    channelListingId,
    status,
  ]);
}

export async function markListingDelisted(tx: DbClient, channelListingId: string): Promise<void> {
  await tx.query(
    `UPDATE listings.channel_listings
     SET status = 'delisted', delisted_at = COALESCE(delisted_at, now()), last_synced_at = now()
     WHERE id = $1`,
    [channelListingId],
  );
}

export async function touchListingSyncedAt(tx: DbClient, channelListingId: string): Promise<void> {
  await tx.query(`UPDATE listings.channel_listings SET last_synced_at = now() WHERE id = $1`, [
    channelListingId,
  ]);
}

export async function insertUrgentManualDelistTask(
  tx: DbClient,
  channelListingId: string,
  payloadSnapshot: Record<string, unknown>,
): Promise<string> {
  const res = await queryRow(
    tx,
    idRow,
    `INSERT INTO listings.manual_tasks (channel_listing_id, task_type, urgency, payload_snapshot)
     VALUES ($1, 'delist', 'urgent', $2)
     RETURNING id`,
    [channelListingId, JSON.stringify(payloadSnapshot)],
  );
  return res?.id ?? '';
}
