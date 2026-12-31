import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import {
  itemStatusColumn,
  listingStatusColumn,
  manualTaskTypeColumn,
  queryRow,
  queryRows,
  timestamptzColumn,
} from '#product/dbRows.js';
import type { ManualTaskType } from '../types.js';

const DEFAULT_MANUAL_TASK_LIMIT = 20;

const lockedManualTaskRow = z.object({
  id: z.string(),
  channel_listing_id: z.string(),
  task_type: manualTaskTypeColumn,
  submitted_external_url: z.string().nullable(),
  status: z.enum(['open', 'completed', 'dismissed']),
  reconciled_at: timestamptzColumn.nullable(),
}) satisfies z.ZodType<LockedManualTaskRow>;
export interface LockedManualTaskRow {
  id: string;
  channel_listing_id: string;
  task_type: ManualTaskType;
  submitted_external_url: string | null;
  status: string;
  reconciled_at: Date | null;
}

const tenantTaskRow = z.object({ id: z.string(), tenant_id: z.string() });
const listingAndItemRow = z.object({
  listing_status: listingStatusColumn,
  item_status: itemStatusColumn,
});

export async function listUnreconciledCompletedManualTasks(
  tx: DbClient,
  limit = DEFAULT_MANUAL_TASK_LIMIT,
): Promise<{ id: string; tenant_id: string }[]> {
  return queryRows(
    tx,
    tenantTaskRow,
    `SELECT id, tenant_id FROM listings.manual_tasks
     WHERE status = 'completed' AND reconciled_at IS NULL
     ORDER BY created_at ASC
     LIMIT $1`,
    [limit],
  );
}

export async function lockManualTask(
  tx: DbClient,
  taskId: string,
): Promise<LockedManualTaskRow | null> {
  return queryRow(
    tx,
    lockedManualTaskRow,
    `SELECT id, channel_listing_id, task_type, submitted_external_url, status, reconciled_at
     FROM listings.manual_tasks WHERE id = $1 FOR UPDATE`,
    [taskId],
  );
}

export async function reopenManualTask(tx: DbClient, taskId: string): Promise<void> {
  await tx.query(
    `UPDATE listings.manual_tasks SET status = 'open', completed_at = NULL WHERE id = $1`,
    [taskId],
  );
}

export async function markManualTaskCompleted(
  tx: DbClient,
  taskId: string,
  submittedExternalUrl?: string | null,
): Promise<boolean> {
  const res = await tx.query(
    `UPDATE listings.manual_tasks
     SET status = 'completed',
         submitted_external_url = COALESCE($2, submitted_external_url),
         completed_at = COALESCE(completed_at, now())
     WHERE id = $1 AND status = 'open'`,
    [taskId, submittedExternalUrl ?? null],
  );
  return (res.rowCount ?? 0) > 0;
}

export async function markManualTaskReconciled(tx: DbClient, taskId: string): Promise<void> {
  await tx.query(`UPDATE listings.manual_tasks SET reconciled_at = now() WHERE id = $1`, [taskId]);
}

export async function lockListingAndItemStatus(
  tx: DbClient,
  channelListingId: string,
): Promise<z.infer<typeof listingAndItemRow> | null> {
  return queryRow(
    tx,
    listingAndItemRow,
    `SELECT cl.status AS listing_status, i.status AS item_status
     FROM listings.channel_listings cl JOIN inventory.items i ON i.id = cl.item_id
     WHERE cl.id = $1 FOR UPDATE OF cl, i`,
    [channelListingId],
  );
}

export async function markListingDelistPendingWithUrl(
  tx: DbClient,
  channelListingId: string,
  externalUrl: string | null,
): Promise<void> {
  await tx.query(
    `UPDATE listings.channel_listings
     SET status = 'delist_pending', external_url = COALESCE($2, external_url), last_synced_at = now()
     WHERE id = $1`,
    [channelListingId, externalUrl],
  );
}

export async function applyManualTaskToListing(
  tx: DbClient,
  channelListingId: string,
  newListingStatus: string,
  externalUrl: string | null,
): Promise<void> {
  await tx.query(
    `UPDATE listings.channel_listings
     SET status = $2, external_url = COALESCE($3, external_url),
         listed_at = CASE WHEN $2 = 'active' THEN COALESCE(listed_at, now()) ELSE listed_at END,
         delisted_at = CASE WHEN $2 = 'delisted' THEN COALESCE(delisted_at, now()) ELSE delisted_at END,
         last_synced_at = now()
     WHERE id = $1`,
    [channelListingId, newListingStatus, externalUrl],
  );
}
