import type { ChannelSummary } from '@/shared/api/apiClient';
import type { InventoryItem, ItemPhoto } from '@/shared/api/apiClient';
import type { ReservationEntry, SaleConflict } from '@/shared/api/apiClient';
import type { AssistedDecisionCard, ManualTask, OfferWithCard } from '@/shared/api/apiClient';

export function buildItem(id: string, overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id,
    internal_sku: null,
    category: 'music_gear',
    title: `Item ${id}`,
    description: null,
    status: 'active',
    location_id: null,
    acquisition_cost_cents: 100,
    listing_price_cents: 15000,
    floor_price_cents: 11500,
    auto_accept_price_cents: null,
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

export function buildPhoto(id: string, altTag: string | null): ItemPhoto {
  return { id, item_id: 'i1', mime_type: 'image/jpeg', size_bytes: 1, alt_tag: altTag };
}

export function buildTask(id: string, overrides: Partial<ManualTask> = {}): ManualTask {
  return {
    id,
    item_id: `item-${id}`,
    item_title: `Task item ${id}`,
    channel: 'poshmark',
    external_url: null,
    task_type: 'publish',
    urgency: 'normal',
    status: 'open',
    payload_snapshot: {},
    submitted_external_url: null,
    created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

export function buildConflict(id: string): SaleConflict {
  return {
    id,
    item_id: 'item-1',
    item_title: 'Double sold synth',
    winning_channel: 'ebay',
    conflicting_channel: 'reverb',
    conflicting_order_ref: null,
    resolved_at: null,
    created_at: '2026-12-01T00:00:00Z',
  };
}

export function buildReservation(id: string): ReservationEntry {
  return {
    id,
    item_id: 'item-1',
    item_title: 'Held pedal',
    channel: 'ebay',
    kind: 'local_pickup',
    status: 'active',
    buyer_label: null,
    agreed_price_cents: 9000,
    expires_at: '2026-12-05T10:00:00Z',
  };
}

export function buildOffer(id: string, card: Partial<AssistedDecisionCard> | null): OfferWithCard {
  return {
    thread: {
      id,
      item_id: 'item-1',
      item_title: `Offer item ${id}`,
      channel: 'ebay',
      buyer_handle: `buyer_${id}`,
      status: 'open',
      latest_buyer_offer_cents: 22500,
      latest_seller_counter_cents: null,
      version: 3,
    },
    decisionCard: card && {
      channel: 'ebay',
      bindingMode: 'binding_payment_pending',
      nonBindingWarning: false,
      offerGrossCents: 22500,
      channelFeeCents: 3000,
      estimatedNetCents: 19500,
      estimatedProfitCents: 9500,
      recommendedAction: 'ACCEPT',
      rationale: 'Meets threshold',
      ...card,
    },
  };
}

export function buildChannel(id: string, overrides: Partial<ChannelSummary> = {}): ChannelSummary {
  return {
    id,
    displayName: id.toUpperCase(),
    tier: 1,
    defaultMode: 'api',
    bindingMode: 'binding_instant',
    authMethod: 'pat',
    hasAppCredentials: false,
    hasCredentials: false,
    connection: null,
    ...overrides,
  };
}
