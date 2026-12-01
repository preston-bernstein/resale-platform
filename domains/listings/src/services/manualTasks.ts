import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import { insertUrgentManualDelistTask } from '../repo/listingRepo.js';
import {
  applyManualTaskToListing,
  listUnreconciledCompletedManualTasks,
  lockListingAndItemStatus,
  lockManualTask,
  markListingDelistPendingWithUrl,
  markManualTaskReconciled,
  reopenManualTask,
} from '../repo/manualTaskRepo.js';
import type { ManualTaskType } from '../types.js';

export { listUnreconciledCompletedManualTasks };

const httpUrlSchema = z
  .string()
  .url()
  .refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
    message: 'submitted_external_url must use http(s)',
  });

const TASK_TARGET_STATUS: Readonly<Record<ManualTaskType, string>> = {
  publish: 'active',
  update_price: 'active',
  update_details: 'active',
  pause: 'paused',
  delist: 'delisted',
  relist_reminder: 'active',
};

const TERMINAL_LISTING_STATUSES: ReadonlySet<string> = new Set([
  'sold_here',
  'delist_pending',
  'delisted',
]);

async function handleStaleTaskReconciliation(
  tx: DbClient,
  task: { id: string; channel_listing_id: string; task_type: ManualTaskType },
  itemStatus: string,
  trimmedUrl: string | null,
): Promise<{ reconciled: boolean; newListingStatus: string }> {
  if (task.task_type === 'publish' && itemStatus === 'Sold') {
    await markListingDelistPendingWithUrl(tx, task.channel_listing_id, trimmedUrl);
    await insertUrgentManualDelistTask(tx, task.channel_listing_id, {
      reason: 'Published after item already Sold',
      actionUrl: trimmedUrl,
    });
  }
  await markManualTaskReconciled(tx, task.id);
  return { reconciled: true, newListingStatus: 'delist_pending' };
}

async function resolveSubmittedPublishUrl(
  tx: DbClient,
  task: { id: string; task_type: ManualTaskType; submitted_external_url: string | null },
): Promise<{ valid: boolean; url: string | null }> {
  const url = task.task_type === 'publish' ? task.submitted_external_url?.trim() || null : null;
  if (url && !httpUrlSchema.safeParse(url).success) {
    await reopenManualTask(tx, task.id);
    return { valid: false, url: null };
  }
  return { valid: true, url };
}

/**
 * Reconciles a completed `listings.manual_tasks` row into `listings.channel_listings`
 * and stamps `reconciled_at = now()` atomically, guarding against stale tasks and invalid URLs.
 */
export async function reconcileCompletedManualTask(
  tx: DbClient,
  taskId: string,
): Promise<{ reconciled: boolean; newListingStatus?: string }> {
  const task = await lockManualTask(tx, taskId);
  if (task?.status !== 'completed' || task.reconciled_at !== null) return { reconciled: false };

  const submitted = await resolveSubmittedPublishUrl(tx, task);
  if (!submitted.valid) return { reconciled: false };

  const current = await lockListingAndItemStatus(tx, task.channel_listing_id);
  if (!current) return { reconciled: false };

  const isStale =
    task.task_type !== 'delist' &&
    (current.item_status !== 'Listed' || TERMINAL_LISTING_STATUSES.has(current.listing_status));
  if (isStale) {
    return handleStaleTaskReconciliation(tx, task, current.item_status, submitted.url);
  }

  const newListingStatus = TASK_TARGET_STATUS[task.task_type];
  await applyManualTaskToListing(tx, task.channel_listing_id, newListingStatus, submitted.url);
  await markManualTaskReconciled(tx, taskId);
  return { reconciled: true, newListingStatus };
}
