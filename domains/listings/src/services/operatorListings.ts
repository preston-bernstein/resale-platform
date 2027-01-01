import type { DbClient } from '#generic/db.js';
import { NotFoundError, PreconditionError } from '#generic/errors.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import { isNullish } from '#generic/nullish.js';
import { transitionItemStatus } from '#inventory';
import type { AlertLinkBuilder } from '#product/actionTokens.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId, ExecutionMode } from '#product/coreTypes.js';
import {
  findItemListingSnapshot,
  findManualTaskRow,
  type ItemListingSnapshotRow,
  insertManualTaskRow,
  listManualTaskRows,
  type ManualTaskListRow,
  upsertChannelListingRow,
} from '../repo/operatorListingRepo.js';
import { buildPublishCopyKit } from './copyKit.js';
import { enqueueSyncJob } from './syncQueue.js';

export {
  enqueueOutboxSyncForItem,
  getListingsDashboardCounts,
  type ListingsDashboardCounts,
  listSaleConflicts,
  resolveSaleConflict,
  type SaleConflictRow,
} from './outboxAndConflicts.js';
export type { ManualTaskListRow };

const DEFAULT_TASK_LIMIT = 50;
const PUBLISH_JOB_PRIORITY = 10;

export function listManualTasks(
  tx: DbClient,
  status: 'open' | 'completed' | 'all' = 'open',
  limit = DEFAULT_TASK_LIMIT,
): Promise<ManualTaskListRow[]> {
  return listManualTaskRows(tx, status, limit);
}

export async function getManualTaskDetail(
  tx: DbClient,
  taskId: string,
): Promise<ManualTaskListRow> {
  const row = await findManualTaskRow(tx, taskId);
  if (!row) throw new NotFoundError('ManualTask', taskId, 'MANUAL_TASK_NOT_FOUND');
  return row;
}

async function notifyCopyKitReady(
  params: { channel: ChannelId; itemTitle: string; askPriceUsd: string; taskId: string },
  notify: { alertSink?: AlertSink | undefined; alertLinks?: AlertLinkBuilder | undefined },
): Promise<void> {
  const taskUrl = notify.alertLinks?.taskUrl?.(params.taskId);
  await trySendAlert(notify.alertSink, {
    title: `New ${params.channel} Copy Kit: ${params.itemTitle}`,
    body: `Ready to paste (${params.askPriceUsd}). Open the Copy Kit to copy & submit the live URL.`,
    priority: 'default',
    tags: ['package'],
    ...(taskUrl
      ? { clickUrl: taskUrl, actions: [{ action: 'view', label: 'Open Copy Kit', url: taskUrl }] }
      : {}),
  });
}

interface CrossListSingleOptions {
  alertSink?: AlertSink | undefined;
  alertLinks?: AlertLinkBuilder | undefined;
  executionModes?: Partial<Record<ChannelId, ExecutionMode>> | undefined;
}

async function crossListSingleChannel(
  tx: DbClient,
  item: ItemListingSnapshotRow,
  channel: ChannelId,
  opts: CrossListSingleOptions,
): Promise<{ apiQueued: boolean; taskId?: string }> {
  const mode = opts.executionModes?.[channel] ?? CHANNEL_CATALOG[channel].defaultMode;
  const copyKit = buildPublishCopyKit(item, channel);
  const listingId = await upsertChannelListingRow(tx, {
    itemId: item.id,
    channel,
    executionMode: mode,
    status: mode === 'assisted' ? 'draft' : 'queued',
  });
  if (mode === 'assisted') {
    const taskId = await insertManualTaskRow(tx, {
      channelListingId: listingId,
      taskType: 'publish',
      urgency: 'normal',
      payloadSnapshot: copyKit,
    });
    await notifyCopyKitReady(
      { channel, itemTitle: item.title, askPriceUsd: copyKit.askPriceUsd, taskId },
      opts,
    );
    return { apiQueued: false, taskId };
  }
  await enqueueSyncJob(tx, {
    channelListingId: listingId,
    jobType: 'publish',
    priority: PUBLISH_JOB_PRIORITY,
    idempotencyKey: `publish:${listingId}:${item.listing_price_cents}`,
  });
  return { apiQueued: true };
}

/**
 * Cross-lists an item onto the requested channels: queues Tier-1 API `sync_jobs`
 * and creates Tier-2 assisted `manual_tasks` with ready-to-paste Copy Kits.
 */
export async function crossListItem(
  tx: DbClient,
  params: {
    itemId: string;
    channels: readonly ChannelId[];
    executionModes?: Partial<Record<ChannelId, ExecutionMode>> | undefined;
    alertSink?: AlertSink | undefined;
    alertLinks?: AlertLinkBuilder | undefined;
  },
): Promise<{ queuedApiJobs: number; createdManualTasks: string[] }> {
  const item = await findItemListingSnapshot(tx, params.itemId);
  if (!item) throw new NotFoundError('Item', params.itemId);
  if (isNullish(item.listing_price_cents)) {
    throw new PreconditionError(
      'Set a listing price before cross-listing',
      'MISSING_LISTING_PRICE',
    );
  }
  if (item.status === 'Unlisted') {
    await transitionItemStatus(tx, { itemId: item.id, from: ['Unlisted'], to: 'Listed' });
  }
  let queuedApiJobs = 0;
  const createdManualTasks: string[] = [];
  for (const channel of params.channels) {
    const res = await crossListSingleChannel(tx, item, channel, params);
    if (res.apiQueued) queuedApiJobs++;
    if (res.taskId) createdManualTasks.push(res.taskId);
  }
  return { queuedApiJobs, createdManualTasks };
}
