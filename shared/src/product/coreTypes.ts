import { type Brand, brandIntRange, brandNonNegativeInt, brandUuid } from '../generic/brand.js';
import { MAX_BASIS_POINTS } from '../generic/money.js';

export type { Brand };

/** Canonical least-privilege PostgreSQL roles provisioned by `00001_core_and_roles.sql`. */
export const DB_ROLES = {
  APP: 'resale_app',
  DISPATCHER: 'resale_worker_dispatcher',
  WEBHOOK_INGESTOR: 'webhook_ingestor',
} as const;

export type TenantId = Brand<string, 'TenantId'>;
export type ItemId = Brand<string, 'ItemId'>;
export type ChannelListingId = Brand<string, 'ChannelListingId'>;
export type ConnectionId = Brand<string, 'ConnectionId'>;
export type ReservationId = Brand<string, 'ReservationId'>;
export type Cents = Brand<number, 'Cents'>;
export type BasisPoints = Brand<number, 'BasisPoints'>;

export const asTenantId = (value: string): TenantId => brandUuid(value, 'TenantId');
export const asItemId = (value: string): ItemId => brandUuid(value, 'ItemId');
export const asChannelListingId = (value: string): ChannelListingId =>
  brandUuid(value, 'ChannelListingId');
export const asConnectionId = (value: string): ConnectionId => brandUuid(value, 'ConnectionId');
export const asReservationId = (value: string): ReservationId => brandUuid(value, 'ReservationId');
export const asCents = (value: number): Cents => brandNonNegativeInt(value, 'Cents');
export const asBasisPoints = (value: number): BasisPoints =>
  brandIntRange(value, 0, MAX_BASIS_POINTS, 'BasisPoints');

export type ItemCategory =
  | 'book'
  | 'clothing'
  | 'electronics'
  | 'music_media'
  | 'music_gear'
  | 'general';

export type ItemStatus =
  | 'Unlisted'
  | 'Listed'
  | 'Sale Pending'
  | 'Sold'
  | 'Removed'
  | 'Donated'
  | 'Discarded';

export type ChannelId =
  | 'ebay'
  | 'reverb'
  | 'discogs'
  | 'etsy'
  | 'poshmark'
  | 'mercari'
  | 'depop'
  | 'grailed'
  | 'swappa'
  | 'vinted'
  | 'fb_marketplace'
  | 'offerup'
  | 'craigslist'
  | 'local_cash'
  | 'other';

export type ExecutionMode = 'api' | 'assisted' | 'automated';

export type BindingMode = 'binding_instant' | 'binding_payment_pending' | 'non_binding';

export type NegotiationLevel = 0 | 1 | 2 | 3;

export interface RemoteListingState {
  exists: boolean;
  status: 'active' | 'paused' | 'ended' | 'sold';
  priceCents: number | null;
}

export const ALL_ITEM_CATEGORIES: readonly ItemCategory[] = [
  'book',
  'clothing',
  'electronics',
  'music_media',
  'music_gear',
  'general',
];
