import type { FeeSchedule } from '#generic/money/money.js';
import type {
  ChannelId,
  ExecutionMode,
  ItemCategory,
  RemoteListingState,
} from '#product/coreTypes.js';

export type { ExecutionMode, RemoteListingState };

export type ChannelListingStatus =
  | 'draft'
  | 'queued'
  | 'active'
  | 'stale'
  | 'paused'
  | 'delist_pending'
  | 'delisted'
  | 'sold_here'
  | 'error';

export type SyncJobType = 'publish' | 'reconcile' | 'pause' | 'resume' | 'delist';

export type SyncJobStatus = 'pending' | 'running' | 'completed' | 'awaiting_manual' | 'dead_letter';

export type ManualTaskType =
  'publish' | 'update_price' | 'update_details' | 'pause' | 'delist' | 'relist_reminder';

export interface ChannelFeeProfile extends FeeSchedule {
  channel: ChannelId;
  pricingStrategy: 'canonical_gross' | 'net_parity';
}

export interface ChannelDraft {
  channel: ChannelId;
  category: ItemCategory;
  title: string;
  description: string;
  conditionLabel: string;
  channelPriceCents: number;
  photoKeys: string[];
  inventoryHash: string;
}

export interface ChannelListingRef {
  id: string;
  itemId: string;
  status: string;
}
