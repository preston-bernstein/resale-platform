import { formatISO } from 'date-fns';
import type { DbClient } from '#generic/db.js';
import type { AlertSink } from '#generic/ntfy.js';
import { isNullish } from '#generic/nullish.js';
import type { ChannelId, ItemStatus } from '#product/coreTypes.js';
import { classifyDrift, type ReconcileActionResult } from '../core/reconciliationRules.js';
import {
  markListingDelisted,
  setListingStatus,
  touchListingSyncedAt,
} from '../repo/listingRepo.js';
import type { ChannelListingStatus, RemoteListingState } from '../types.js';
import { recordExternalSaleAndFanout } from './delistFanout.js';
import { enqueueSyncJob } from './syncQueue.js';

export type { ReconcileActionResult };

const RECONCILE_PRICE_PRIORITY = 5;

async function applyListingDriftUpdate(
  tx: DbClient,
  action: Exclude<ReconcileActionResult['action'], 'healed_remote_sale'>,
  params: {
    channelListingId: string;
    localItemStatus: ItemStatus;
    desiredPriceCents: number | null;
  },
): Promise<void> {
  const { channelListingId, localItemStatus, desiredPriceCents } = params;
  if (action === 'enqueued_delist') {
    await setListingStatus(tx, channelListingId, 'delist_pending');
    await enqueueSyncJob(tx, {
      channelListingId,
      jobType: 'delist',
      priority: 1,
      idempotencyKey: `reconcile-delist:${channelListingId}:${localItemStatus}`,
    });
  } else if (action === 'marked_delisted') {
    await markListingDelisted(tx, channelListingId);
  } else if (action === 'enqueued_price_fix') {
    await setListingStatus(tx, channelListingId, 'stale');
    await enqueueSyncJob(tx, {
      channelListingId,
      jobType: 'reconcile',
      priority: RECONCILE_PRICE_PRIORITY,
      idempotencyKey: `reconcile-price:${channelListingId}:${desiredPriceCents}`,
    });
  } else {
    await touchListingSyncedAt(tx, channelListingId);
  }
}

function resolveHealedSalePriceCents(
  remotePriceCents: number | null,
  desiredPriceCents: number | null,
): number {
  if (
    !isNullish(remotePriceCents) &&
    Number.isSafeInteger(remotePriceCents) &&
    remotePriceCents >= 0
  ) {
    return remotePriceCents;
  }
  if (
    !isNullish(desiredPriceCents) &&
    Number.isSafeInteger(desiredPriceCents) &&
    desiredPriceCents >= 0
  ) {
    return desiredPriceCents;
  }
  return 0;
}

/**
 * Level-Triggered Anti-Entropy Reconciler (Feature Spec 03):
 * Compares desired local state against `actualRemoteState` returned by `ListingPort.getRemoteState()`.
 */
export async function reconcileListingAgainstRemote(
  tx: DbClient,
  params: {
    channelListingId: string;
    itemId: string;
    channel: ChannelId;
    localItemStatus: ItemStatus;
    localListingStatus: ChannelListingStatus;
    desiredPriceCents: number | null;
    remote: RemoteListingState;
  },
  alertSink: AlertSink,
): Promise<ReconcileActionResult> {
  const action = classifyDrift(params);
  if (action === 'healed_remote_sale') {
    await recordExternalSaleAndFanout(
      tx,
      {
        itemId: params.itemId,
        winningChannel: params.channel,
        salePriceCents: resolveHealedSalePriceCents(
          params.remote.priceCents,
          params.desiredPriceCents,
        ),
        saleDate: formatISO(new Date(), { representation: 'date' }),
        externalOrderRef: `reconcile:${params.channelListingId}`,
      },
      alertSink,
    );
    return { action };
  }
  await applyListingDriftUpdate(tx, action, params);
  return { action };
}
