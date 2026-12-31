import type { DbClient } from '#generic/db.js';
import { NotFoundError, ValidationError } from '#generic/errors.js';
import type { AlertSink } from '#generic/ntfy.js';
import { transitionItemStatus } from '#inventory';
import type { AlertLinkBuilder } from '#product/actionTokens.js';
import type { ChannelId, ItemStatus } from '#product/coreTypes.js';
import {
  cancelSupersededPendingWork,
  findActiveSiblingListings,
  insertUrgentManualDelistTask,
  lockItemForSale,
  markListingSoldHere,
  setListingStatus,
} from '../repo/listingRepo.js';
import {
  type AssistedDelistTarget,
  buildSaleConflictRecord,
  notifyAssistedDelists,
  recordSaleConflictOutcome,
} from './delistAlerts.js';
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

interface AlertContext {
  alertSink: AlertSink;
  alertLinks?: AlertLinkBuilder | undefined;
}

function handleAlreadySoldCollision(
  tx: DbClient,
  item: { title: string; sale_platform: ChannelId | null },
  input: ExternalSaleInput,
  alerts: AlertContext,
): Promise<SaleFanoutResult> {
  if (item.sale_platform === input.winningChannel) {
    return Promise.resolve({
      outcome: 'ignored_already_same_channel',
      apiDelistQueued: 0,
      assistedDelistTasks: 0,
    });
  }
  const conflict = buildSaleConflictRecord(item.title, item.sale_platform, input);
  return recordSaleConflictOutcome(tx, conflict, alerts.alertSink, alerts.alertLinks);
}

async function fanoutSiblingDelists(tx: DbClient, itemTitle: string, input: ExternalSaleInput) {
  await cancelSupersededPendingWork(tx, input.itemId);
  const siblings = await findActiveSiblingListings(tx, input.itemId, input.winningChannel);
  let apiDelistQueued = 0;
  let assistedDelistTasks = 0;
  const assistedTargets: AssistedDelistTarget[] = [];

  for (const listing of siblings) {
    await setListingStatus(tx, listing.id, 'delist_pending');
    if (listing.execution_mode === 'assisted') {
      const taskId = await insertUrgentManualDelistTask(tx, listing.id, {
        itemTitle,
        winningChannel: input.winningChannel,
        actionUrl: listing.external_url,
      });
      assistedDelistTasks++;
      assistedTargets.push({ taskId, channel: listing.channel, url: listing.external_url });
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
  return { apiDelistQueued, assistedDelistTasks, assistedTargets };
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
  item: { title: string; status: ItemStatus },
  input: ExternalSaleInput,
  alerts: AlertContext,
): Promise<SaleFanoutResult> {
  const conflict = await recordSaleConflictOutcome(
    tx,
    buildSaleConflictRecord(item.title, 'other', input, { itemStatus: item.status }),
    alerts.alertSink,
    alerts.alertLinks,
  );
  const fanout = await fanoutSiblingDelists(tx, item.title, input);
  return {
    ...conflict,
    apiDelistQueued: fanout.apiDelistQueued,
    assistedDelistTasks: fanout.assistedDelistTasks,
  };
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
  alertLinks?: AlertLinkBuilder,
): Promise<SaleFanoutResult> {
  if (input.externalOrderRef.trim().length === 0)
    throw new ValidationError('externalOrderRef must be a non-empty string');
  const item = await lockItemForSale(tx, input.itemId);
  if (!item) throw new NotFoundError('Item', input.itemId);
  const alerts: AlertContext = { alertSink, alertLinks };
  if (item.status === 'Sold') return handleAlreadySoldCollision(tx, item, input, alerts);
  if (item.status !== 'Listed' && item.status !== 'Sale Pending')
    return handleWithdrawnItemSale(tx, item, input, alerts);
  await transitionToSoldAndMarkWinning(tx, item.status, input);
  const fanout = await fanoutSiblingDelists(tx, item.title, input);
  const alertDeliveryError = await notifyAssistedDelists(alertSink, {
    itemTitle: item.title,
    winningChannel: input.winningChannel,
    assistedTargets: fanout.assistedTargets,
    alertLinks,
  });
  return {
    outcome: 'sold_and_fanned_out',
    apiDelistQueued: fanout.apiDelistQueued,
    assistedDelistTasks: fanout.assistedDelistTasks,
    ...(alertDeliveryError ? { alertDeliveryError } : {}),
  };
}
