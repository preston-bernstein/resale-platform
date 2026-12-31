import type { DbClient } from '#generic/db.js';
import { NotFoundError } from '#generic/errors.js';
import { orIfEmpty } from '#generic/nullish.js';
import { insertUrgentManualDelistTask } from '../repo/listingRepo.js';
import {
  applyManualTaskToListing,
  listUnreconciledCompletedManualTasks,
  lockListingAndItemStatus,
  lockManualTask,
  markListingDelistPendingWithUrl,
  markManualTaskCompleted,
  markManualTaskReconciled,
  reopenManualTask,
} from '../repo/manualTaskRepo.js';
import type { ManualTaskType } from '../types.js';

export { listUnreconciledCompletedManualTasks };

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
    return handleStaleTaskReconciliation(tx, task, current, submitted.url);
  }

  const newListingStatus = TASK_TARGET_STATUS[task.task_type];
  await applyManualTaskToListing(tx, task.channel_listing_id, newListingStatus, submitted.url);
  await markManualTaskReconciled(tx, taskId);
  return { reconciled: true, newListingStatus };
}

/**
 * Atomically marks an open manual task completed (from the PWA or a signed ntfy 1-tap action)
 * and immediately reconciles the parent `channel_listings` row in the same transaction.
 */
export async function completeAndReconcileManualTask(
  tx: DbClient,
  taskId: string,
  submittedExternalUrl?: string | null,
): Promise<{
  taskId: string;
  reconciled: boolean;
  alreadyCompleted: boolean;
  newListingStatus?: string;
}> {
  const locked = await lockManualTask(tx, taskId);
  if (!locked) throw new NotFoundError('ManualTask', taskId, 'MANUAL_TASK_NOT_FOUND');
  if (locked.status === 'completed' && locked.reconciled_at !== null) {
    return { taskId, reconciled: false, alreadyCompleted: true };
  }
  if (locked.status === 'open') {
    await markManualTaskCompleted(tx, taskId, submittedExternalUrl);
  }
  const result = await reconcileCompletedManualTask(tx, taskId);
  return { taskId, alreadyCompleted: false, ...result };
}

function isValidHttpUrl(candidate: string): boolean {
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function handleStaleTaskReconciliation(
  tx: DbClient,
  task: { id: string; channel_listing_id: string; task_type: ManualTaskType },
  current: { listing_status: string; item_status: string },
  trimmedUrl: string | null,
): Promise<{ reconciled: boolean; newListingStatus: string }> {
  const needsUrgentDelist = task.task_type === 'publish' && current.listing_status !== 'sold_here';
  if (needsUrgentDelist) {
    await markListingDelistPendingWithUrl(tx, task.channel_listing_id, trimmedUrl);
    await insertUrgentManualDelistTask(tx, task.channel_listing_id, {
      reason: `Published after item status became ${current.item_status}`,
      actionUrl: trimmedUrl,
    });
  }
  await markManualTaskReconciled(tx, task.id);
  return {
    reconciled: true,
    newListingStatus: needsUrgentDelist ? 'delist_pending' : current.listing_status,
  };
}

async function resolveSubmittedPublishUrl(
  tx: DbClient,
  task: { id: string; task_type: ManualTaskType; submitted_external_url: string | null },
): Promise<{ valid: boolean; url: string | null }> {
  const url =
    task.task_type === 'publish' ? orIfEmpty(task.submitted_external_url?.trim(), null) : null;
  if (url && !isValidHttpUrl(url)) {
    await reopenManualTask(tx, task.id);
    return { valid: false, url: null };
  }
  return { valid: true, url };
}
