export interface DashboardCounts {
  openManualTasks: number;
  urgentDelistTasks: number;
  openConflicts: number;
  pendingSyncJobs: number;
  openOffers: number;
  activeReservations: number;
  expiredReservations: number;
  degradedChannels: number;
}

export interface InventoryItem {
  id: string;
  internal_sku: string | null;
  category: 'book' | 'clothing' | 'electronics' | 'music_media' | 'music_gear' | 'general';
  title: string;
  description: string | null;
  status: string;
  location_id: string | null;
  acquisition_cost_cents: number;
  listing_price_cents: number | null;
  floor_price_cents: number | null;
  auto_accept_price_cents: number | null;
  primary_photo_id?: string | null;
  updated_at: string;
}

export interface ItemPhoto {
  id: string;
  item_id: string;
  mime_type: string;
  size_bytes: number | null;
  alt_tag: string | null;
}

export interface LocationEntry {
  id: string;
  code: string;
  label: string;
}

export interface ManualTask {
  id: string;
  item_id: string;
  item_title: string;
  channel: string;
  external_url: string | null;
  task_type: string;
  urgency: 'urgent' | 'normal' | 'low';
  status: string;
  payload_snapshot: Record<string, unknown>;
  submitted_external_url: string | null;
  created_at: string;
}

export interface SaleConflict {
  id: string;
  item_id: string;
  item_title: string;
  winning_channel: string;
  conflicting_channel: string;
  conflicting_order_ref: string | null;
  resolved_at: string | null;
  created_at: string;
}

/** @public */
export interface AssistedDecisionCard {
  channel: string;
  bindingMode: string;
  nonBindingWarning: boolean;
  offerGrossCents: number;
  channelFeeCents: number;
  estimatedNetCents: number;
  estimatedProfitCents: number;
  recommendedAction: 'ACCEPT' | 'COUNTER' | 'DECLINE' | 'REVIEW';
  suggestedCounterCents?: number;
  rationale: string;
  cannedLocalReply?: string;
}

export interface OfferWithCard {
  thread: {
    id: string;
    item_id: string;
    item_title: string;
    channel: string;
    buyer_handle: string;
    status: string;
    latest_buyer_offer_cents: number | null;
    latest_seller_counter_cents: number | null;
    version: number;
  };
  decisionCard: AssistedDecisionCard | null;
}

export interface ReservationEntry {
  id: string;
  item_id: string;
  item_title: string;
  channel: string;
  kind: string;
  status: string;
  agreed_price_cents: number;
  buyer_label: string | null;
  expires_at: string;
}

/** @public */
export interface ExternalConnectorSummary {
  channel: string;
  endpointUrl: string;
  timeoutMs: number;
  isEnabled: boolean;
  updatedAt: string;
}

export interface ChannelSummary {
  id: string;
  displayName: string;
  tier: number;
  defaultMode: string;
  bindingMode: string;
  authMethod: 'pat' | 'oauth2_pkce' | 'assisted';
  hasAppCredentials: boolean;
  hasCredentials: boolean;
  externalConnector?: ExternalConnectorSummary | null;
  connection: {
    id: string;
    environment?: string;
    status: string;
    execution_mode: string;
    external_account_id?: string | null;
    circuit_state: string;
    consecutive_failures: number;
    has_active_consent: boolean;
    has_credentials?: boolean;
    last_error: string | null;
  } | null;
}

export interface ChannelTestResult {
  ok: boolean;
  channel: string;
  environment: string;
  httpStatus: number | null;
  accountLabel: string | null;
  error: string | null;
  latencyMs: number;
}
