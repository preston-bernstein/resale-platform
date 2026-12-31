import {
  type ItemListingSnapshotRow,
  itemListingSnapshotRow,
  type ManualTaskListRow,
  manualTaskListRow,
} from './operatorListingRows.js';

export type { ItemListingSnapshotRow, ManualTaskListRow } from './operatorListingRows.js';

import type { DbClient } from '#generic/db.js';
import type { ChannelId, ExecutionMode } from '#product/coreTypes.js';
import { idRow, queryRow, queryRows } from '#product/dbRows.js';
import type { ManualTaskType } from '../types.js';

const DEFAULT_LIMIT = 50;

export async function listManualTaskRows(
  tx: DbClient,
  status: 'open' | 'completed' | 'all' = 'open',
  limit = DEFAULT_LIMIT,
): Promise<ManualTaskListRow[]> {
  return queryRows(
    tx,
    manualTaskListRow,
    `SELECT mt.id, mt.channel_listing_id, cl.item_id, i.title AS item_title,
            cl.channel, cl.external_url, mt.task_type, mt.urgency, mt.status,
            mt.payload_snapshot, mt.submitted_external_url, mt.created_at::text AS created_at
     FROM listings.manual_tasks mt
     JOIN listings.channel_listings cl ON cl.id = mt.channel_listing_id
     JOIN inventory.items i ON i.id = cl.item_id
     WHERE ($1 = 'all' OR mt.status = $1)
     ORDER BY CASE mt.urgency WHEN 'urgent' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, mt.created_at DESC
     LIMIT $2`,
    [status, limit],
  );
}

export async function findManualTaskRow(
  tx: DbClient,
  taskId: string,
): Promise<ManualTaskListRow | null> {
  return queryRow(
    tx,
    manualTaskListRow,
    `SELECT mt.id, mt.channel_listing_id, cl.item_id, i.title AS item_title,
            cl.channel, cl.external_url, mt.task_type, mt.urgency, mt.status,
            mt.payload_snapshot, mt.submitted_external_url, mt.created_at::text AS created_at
     FROM listings.manual_tasks mt
     JOIN listings.channel_listings cl ON cl.id = mt.channel_listing_id
     JOIN inventory.items i ON i.id = cl.item_id
     WHERE mt.id = $1`,
    [taskId],
  );
}

export async function findItemListingSnapshot(
  tx: DbClient,
  itemId: string,
): Promise<ItemListingSnapshotRow | null> {
  return queryRow(
    tx,
    itemListingSnapshotRow,
    `SELECT id, title, description, category, status, listing_price_cents, floor_price_cents
     FROM inventory.items WHERE id = $1 FOR UPDATE`,
    [itemId],
  );
}

export async function upsertChannelListingRow(
  tx: DbClient,
  params: { itemId: string; channel: ChannelId; executionMode: ExecutionMode; status: string },
): Promise<string> {
  const res = await queryRow(
    tx,
    idRow,
    `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (tenant_id, item_id, channel) DO UPDATE
       SET execution_mode = EXCLUDED.execution_mode,
           status = CASE WHEN listings.channel_listings.status = 'sold_here' THEN 'sold_here' ELSE EXCLUDED.status END
     RETURNING id`,
    [params.itemId, params.channel, params.executionMode, params.status],
  );
  return res?.id ?? '';
}

export async function insertManualTaskRow(
  tx: DbClient,
  params: {
    channelListingId: string;
    taskType: ManualTaskType;
    urgency: 'urgent' | 'normal' | 'low';
    payloadSnapshot: Record<string, unknown>;
  },
): Promise<string> {
  const res = await queryRow(
    tx,
    idRow,
    `INSERT INTO listings.manual_tasks (channel_listing_id, task_type, urgency, payload_snapshot)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [
      params.channelListingId,
      params.taskType,
      params.urgency,
      JSON.stringify(params.payloadSnapshot),
    ],
  );
  return res?.id ?? '';
}
