import type { DbClient } from '#generic/db.js';
import { NotFoundError } from '#generic/errors.js';
import type { AlertSink } from '#generic/ntfy.js';
import { transitionItemStatus } from '#inventory';
import type { ChannelId, ItemStatus } from '#product/coreTypes.js';
import {
  cancelSupersededPendingWork,
  findActiveSiblingListings,
  insertSaleConflict,
  insertUrgentManualDelistTask,
  lockItemForSale,
  markListingSoldHere,
  setListingStatus,
} from '../repo/listingRepo.js';
import { notifyAssistedDelists, notifyDoubleSaleConflict } from './delistAlerts.js';
import { enqueueSyncJob } from './syncQueue.js';

export interface ExternalSaleInput {
  itemId: string;
  winningChannel: ChannelId;
  salePriceCents: number;
  /** ISO-8601 calendar date (`YYYY-MM-DD`). */
  saleDate: string;
  externalOrderRef: string;
}

export interface SaleFanoutResult {
  outcome: 'sold_and_fanned_out' | 'conflict_double_sale' | 'ignored_already_same_channel';
  apiDelistQueued: number;
  assistedDelistTasks: number;
  alertDeliveryError?: string;
}

async function handleAlreadySoldCollision(
  tx: DbClient,
  item: { title: string; sale_platform: ChannelId | null },
  input: ExternalSaleInput,
  alertSink: AlertSink,
): Promise<SaleFanoutResult> {
  if (item.sale_platform === input.winningChannel) {
    return { outcome: 'ignored_already_same_channel', apiDelistQueued: 0, assistedDelistTasks: 0 };
  }
  await insertSaleConflict(tx, {
    itemId: input.itemId,
    winningChannel: item.sale_platform ?? 'other',
    conflictingChannel: input.winningChannel,
    conflictingOrderRef: input.externalOrderRef,
    details: { salePriceCents: input.salePriceCents, saleDate: input.saleDate },
  });
  const alertDeliveryError = await notifyDoubleSaleConflict(alertSink, {
    itemTitle: item.title,
    existingPlatform: item.sale_platform,
    conflictingChannel: input.winningChannel,
    externalOrderRef: input.externalOrderRef,
  });
  return {
    outcome: 'conflict_double_sale',
    apiDelistQueued: 0,
    assistedDelistTasks: 0,
    ...(alertDeliveryError ? { alertDeliveryError } : {}),
  };
}

async function fanoutSiblingDelists(tx: DbClient, itemTitle: string, input: ExternalSaleInput) {
  await cancelSupersededPendingWork(tx, input.itemId);
  const siblings = await findActiveSiblingListings(tx, input.itemId, input.winningChannel);
  let apiDelistQueued = 0;
  let assistedDelistTasks = 0;
  const assistedUrls: Array<{ channel: string; url: string | null }> = [];

  for (const listing of siblings) {
    await setListingStatus(tx, listing.id, 'delist_pending');
    if (listing.execution_mode === 'assisted') {
      await insertUrgentManualDelistTask(tx, listing.id, {
        itemTitle,
        winningChannel: input.winningChannel,
        actionUrl: listing.external_url,
      });
      assistedDelistTasks++;
      assistedUrls.push({ channel: listing.channel, url: listing.external_url });
    } else {
      await enqueueSyncJob(tx, {
        channelListingId: listing.id,
        jobType: 'delist',
        priority: 1,
        idempotencyKey: `delist:${listing.id}:${input.externalOrderRef}`,
      });
      apiDelistQueued++;
    }
  }
  return { apiDelistQueued, assistedDelistTasks, assistedUrls };
}

async function transitionToSoldAndMarkWinning(
  tx: DbClient,
  currentStatus: ItemStatus,
  input: ExternalSaleInput,
): Promise<void> {
  if (currentStatus === 'Listed') {
    await transitionItemStatus(tx, { itemId: input.itemId, from: ['Listed'], to: 'Sale Pending' });
  }
  await transitionItemStatus(tx, {
    itemId: input.itemId,
    from: ['Sale Pending'],
    to: 'Sold',
    sale: {
      salePriceCents: input.salePriceCents,
      salePlatform: input.winningChannel,
      saleDate: input.saleDate,
    },
  });
  await markListingSoldHere(tx, input.itemId, input.winningChannel);
}

async function handleWithdrawnItemSale(
  tx: DbClient,
  itemTitle: string,
  input: ExternalSaleInput,
  alertSink: AlertSink,
): Promise<SaleFanoutResult> {
  const conflict = await handleAlreadySoldCollision(
    tx,
    { title: itemTitle, sale_platform: 'other' },
    input,
    alertSink,
  );
  const { apiDelistQueued, assistedDelistTasks } = await fanoutSiblingDelists(tx, itemTitle, input);
  return { ...conflict, apiDelistQueued, assistedDelistTasks };
}

/**
 * 1-of-1 Anti-Double-Sell Engine (Feature Spec 04):
 * Atomically locks `inventory.items` to `Sold`, detects cross-channel collisions,
 * queues priority-1 API delists, and fires urgent ntfy + manual_tasks for assisted channels.
 */
export async function recordExternalSaleAndFanout(
  tx: DbClient,
  input: ExternalSaleInput,
  alertSink: AlertSink,
): Promise<SaleFanoutResult> {
  const item = await lockItemForSale(tx, input.itemId);
  if (!item) throw new NotFoundError('Item', input.itemId);
  if (item.status === 'Sold') return handleAlreadySoldCollision(tx, item, input, alertSink);
  if (item.status !== 'Listed' && item.status !== 'Sale Pending') {
    return handleWithdrawnItemSale(tx, item.title, input, alertSink);
  }
  await transitionToSoldAndMarkWinning(tx, item.status, input);
  const fanout = await fanoutSiblingDelists(tx, item.title, input);
  const { apiDelistQueued, assistedDelistTasks } = fanout;
  const alertDeliveryError = await notifyAssistedDelists(
    alertSink,
    item.title,
    input.winningChannel,
    fanout.assistedUrls,
  );
  return {
    outcome: 'sold_and_fanned_out',
    apiDelistQueued,
    assistedDelistTasks,
    ...(alertDeliveryError ? { alertDeliveryError } : {}),
  };
}
