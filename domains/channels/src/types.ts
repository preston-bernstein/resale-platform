import type { ChannelCatalogEntry } from '#product/channelCatalog.js';
import type { BindingMode, ExecutionMode, RemoteListingState } from '#product/coreTypes.js';

export {
  ChannelCooldownError,
  ConnectorAuthRevokedError,
  ConnectorError,
  ConnectorGatingError,
  ConnectorNotConfiguredError,
  ConnectorPlatformError,
  ConnectorRateLimitedError,
  ConnectorUnsupportedOperationError,
  UnsupportedCategoryError,
} from './core/errors.js';

export type ChannelExecutionMode = ExecutionMode;
export type ChannelBindingMode = BindingMode;
export type AdapterRemoteState = RemoteListingState;
export type ListingMutationResult = { ok: true } | { ok: false; reason: 'not_found' };

export type CapabilityDescriptor = Pick<
  ChannelCatalogEntry,
  | 'channel'
  | 'tier'
  | 'executionModes'
  | 'defaultMode'
  | 'supportedCategories'
  | 'negotiationLevel'
  | 'supportsCounter'
  | 'supportsPause'
  | 'bindingMode'
>;

export interface AdapterListingPayload {
  itemId: string;
  title: string;
  description: string;
  conditionLabel: string;
  priceCents: number;
  photoKeys: readonly string[];
  locationCode?: string | null;
  categorySpecific?: Record<string, unknown>;
}

export interface ListingPort {
  createListing(
    accessToken: string,
    payload: AdapterListingPayload,
    options?: { draftOnly?: boolean; sandbox?: boolean },
  ): Promise<{ externalListingId: string; externalUrl?: string | undefined }>;
  updateListing(
    accessToken: string,
    externalListingId: string,
    patch: Partial<Pick<AdapterListingPayload, 'title' | 'description' | 'priceCents'>>,
  ): Promise<ListingMutationResult>;
  pauseListing(accessToken: string, externalListingId: string): Promise<ListingMutationResult>;
  resumeListing(accessToken: string, externalListingId: string): Promise<ListingMutationResult>;
  delist(accessToken: string, externalListingId: string): Promise<ListingMutationResult>;
  getRemoteState(accessToken: string, externalListingId: string): Promise<AdapterRemoteState>;
}

export interface NegotiationRulesPort {
  pushNativeRules(
    accessToken: string,
    externalListingId: string,
    rules: {
      offersEnabled: boolean;
      autoAcceptCents: number | null;
      autoDeclineCents: number | null;
    },
  ): Promise<{ applied: boolean; reason?: string }>;
}

export interface NormalizedInboundOffer {
  externalOfferId: string;
  externalListingId: string;
  buyerHandle: string;
  buyerOfferCents: number;
  buyerMessage: string | null;
  expiresAt: Date | null;
}

export interface OfferApiPort {
  listOpenOffers(accessToken: string): Promise<NormalizedInboundOffer[]>;
  acceptOffer(accessToken: string, externalOfferId: string): Promise<void>;
  declineOffer(accessToken: string, externalOfferId: string): Promise<void>;
  counterOffer?(accessToken: string, externalOfferId: string, counterCents: number): Promise<void>;
  sendProactiveOffer?(
    accessToken: string,
    externalListingId: string,
    offerPriceCents: number,
  ): Promise<{ externalOfferId: string }>;
}

export interface NormalizedOrder {
  externalOrderId: string;
  externalListingId: string;
  salePriceCents: number;
  /** ISO-8601 calendar date (`YYYY-MM-DD`). */
  saleDate: string;
  paid: boolean;
}

export interface OrderSyncPort {
  fetchRecentOrders(accessToken: string, since: Date): Promise<NormalizedOrder[]>;
}

export interface ChannelAdapter {
  readonly capabilities: CapabilityDescriptor;
  readonly listingPort?: ListingPort;
  readonly negotiationRulesPort?: NegotiationRulesPort;
  readonly offerApiPort?: OfferApiPort;
  readonly orderSyncPort?: OrderSyncPort;
}

export interface InboxMessageRow {
  id: string;
  external_thread_id: string;
  external_message_id: string;
  external_listing_id: string | null;
  buyer_handle: string;
  body: string;
  thread_url: string | null;
  status: 'pending' | 'replied' | 'needs_review' | 'ignored';
  reply_body: string | null;
  policy_action: string | null;
}
