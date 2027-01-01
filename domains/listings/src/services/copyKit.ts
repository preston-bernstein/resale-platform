import { unwrap } from '#generic/errors.js';
import { formatUsd } from '#generic/money/money.js';
import type { CanonicalItem } from '#inventory';
import type { ChannelId } from '#product/coreTypes.js';
import { DEFAULT_FEE_PROFILES, translateForChannel } from '../core/translator.js';
import type { ItemListingSnapshotRow } from '../repo/operatorListingRepo.js';

export function buildPublishCopyKit(item: ItemListingSnapshotRow, channel: ChannelId) {
  const draft = unwrap(
    translateForChannel({
      item: toCanonicalSnapshot(item),
      details: { condition: 'Good' },
      photos: [],
      channel,
      feeProfile: DEFAULT_FEE_PROFILES[channel],
    }),
  );
  return {
    channel,
    title: draft.title,
    description: draft.description,
    askPriceCents: draft.channelPriceCents,
    askPriceUsd: formatUsd(draft.channelPriceCents),
  };
}

function toCanonicalSnapshot(item: ItemListingSnapshotRow): CanonicalItem {
  return {
    id: item.id,
    tenant_id: '00000000-0000-4000-8000-000000000000',
    internal_sku: null,
    category: item.category,
    title: item.title,
    description: item.description,
    status: item.status,
    location_id: null,
    weight_oz: null,
    length_in: null,
    width_in: null,
    height_in: null,
    acquisition_cost_cents: 0,
    acquisition_date: '2026-01-01',
    listing_price_cents: item.listing_price_cents,
    floor_price_cents: item.floor_price_cents,
    auto_accept_price_cents: null,
    target_net_floor_cents: item.floor_price_cents,
    sale_price_cents: null,
    sale_platform: null,
    sale_date: null,
    notes: null,
  };
}
