import { isNullish } from '#generic/nullish.js';
import type { ItemStatus } from '#product/coreTypes.js';
import type { ChannelListingStatus, RemoteListingState } from '../types.js';

export interface ReconcileActionResult {
  action:
    | 'in_sync'
    | 'healed_remote_sale'
    | 'marked_delisted'
    | 'enqueued_price_fix'
    | 'enqueued_delist';
}

const NON_ACTIVE_ITEM_STATUSES: ReadonlySet<ItemStatus> = new Set([
  'Sold',
  'Removed',
  'Donated',
  'Discarded',
  'Unlisted',
]);
const DELISTABLE_LISTING_STATUSES: ReadonlySet<ChannelListingStatus> = new Set([
  'active',
  'stale',
  'paused',
  'queued',
  'delist_pending',
]);

const LIVE_REMOTE_STATUSES: ReadonlySet<RemoteListingState['status']> = new Set([
  'active',
  'paused',
]);

function isPriceDrifted(
  localItemStatus: ItemStatus,
  desiredPriceCents: number | null,
  remote: RemoteListingState,
): boolean {
  return (
    localItemStatus === 'Listed' &&
    remote.status === 'active' &&
    !isNullish(desiredPriceCents) &&
    !isNullish(remote.priceCents) &&
    remote.priceCents !== desiredPriceCents
  );
}

export function classifyDrift(params: {
  localItemStatus: ItemStatus;
  localListingStatus: ChannelListingStatus;
  desiredPriceCents: number | null;
  remote: RemoteListingState;
}): ReconcileActionResult['action'] {
  const { localItemStatus, localListingStatus, desiredPriceCents, remote } = params;
  if (remote.status === 'sold' && localListingStatus !== 'sold_here') {
    return 'healed_remote_sale';
  }
  if (
    NON_ACTIVE_ITEM_STATUSES.has(localItemStatus) &&
    remote.exists &&
    LIVE_REMOTE_STATUSES.has(remote.status)
  ) {
    return 'enqueued_delist';
  }
  if (
    (!remote.exists || remote.status === 'ended') &&
    DELISTABLE_LISTING_STATUSES.has(localListingStatus)
  ) {
    return 'marked_delisted';
  }
  return isPriceDrifted(localItemStatus, desiredPriceCents, remote)
    ? 'enqueued_price_fix'
    : 'in_sync';
}
