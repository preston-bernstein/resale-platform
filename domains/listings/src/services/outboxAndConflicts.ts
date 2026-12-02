import type { DbClient } from '#generic/db.js';
import { NotFoundError } from '#generic/errors.js';
import {
  type ListingsDashboardCounts,
  listSaleConflictRows,
  queryListingsDashboardCounts,
  resolveSaleConflictRow,
  type SaleConflictRow,
} from '../repo/conflictRepo.js';
import { findActiveSiblingListings, setListingStatus } from '../repo/listingRepo.js';
import { insertManualTaskRow } from '../repo/operatorListingRepo.js';
import { enqueueSyncJob } from './syncQueue.js';

export type { ListingsDashboardCounts, SaleConflictRow };

const UPDATE_JOB_PRIORITY = 5;

export function listSaleConflicts(tx: DbClient, onlyOpen = true): Promise<SaleConflictRow[]> {
  return listSaleConflictRows(tx, onlyOpen);
}

export async function resolveSaleConflict(
  tx: DbClient,
  conflictId: string,
  resolutionNote: string,
): Promise<{ conflictId: string; resolved: true }> {
  const updated = await resolveSaleConflictRow(tx, conflictId, resolutionNote);
  if (!updated) throw new NotFoundError('SaleConflict', conflictId, 'CONFLICT_NOT_FOUND');
  return { conflictId, resolved: true };
}

/**
 * Reacts to an `inventory.outbox_events` change (from NocoDB or PWA) by marking active
 * channel listings stale and enqueueing reconcile sync jobs / manual tasks automatically.
 */
export async function enqueueOutboxSyncForItem(
  tx: DbClient,
  params: { itemId: string; eventId: number; eventType: string },
): Promise<number> {
  if (params.eventType !== 'item.price_changed' && params.eventType !== 'item.updated') return 0;
  const listings = await findActiveSiblingListings(tx, params.itemId, 'other');
  let scheduled = 0;
  for (const listing of listings) {
    await setListingStatus(tx, listing.id, 'stale');
    const taskType = params.eventType === 'item.price_changed' ? 'update_price' : 'update_details';
    if (listing.execution_mode === 'assisted') {
      await insertManualTaskRow(tx, {
        channelListingId: listing.id,
        taskType,
        urgency: 'normal',
        payloadSnapshot: { reason: params.eventType, outboxEventId: params.eventId },
      });
    } else {
      await enqueueSyncJob(tx, {
        channelListingId: listing.id,
        jobType: 'reconcile',
        priority: UPDATE_JOB_PRIORITY,
        idempotencyKey: `outbox:${params.eventId}:${listing.id}`,
      });
    }
    scheduled++;
  }
  return scheduled;
}

export function getListingsDashboardCounts(tx: DbClient): Promise<ListingsDashboardCounts> {
  return queryListingsDashboardCounts(tx);
}
