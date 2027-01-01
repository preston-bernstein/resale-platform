import { centsToDollarsNumber, fractionToCents } from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import { createPkcePair } from '#generic/security/crypto.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import {
  type AdapterListingPayload,
  type AdapterRemoteState,
  type ChannelAdapter,
  ConnectorNotConfiguredError,
  ConnectorPlatformError,
  type ListingPort,
} from '../types.js';
import { buildEtsyOrderSyncPort } from './etsyOrders.js';
import {
  type ChannelHttpClient,
  createChannelHttpClient,
  NOT_FOUND_REMOTE_STATE,
} from './httpClient.js';
import { etsyListingCreatedSchema, etsyRemoteListingSchema } from './listingSchemas.js';

export { createPkcePair };

export interface EtsyAdapterConfig {
  apiKey: string;
  shopId: string;
  draftOnlyDefault?: boolean;
  fetchImpl?: typeof fetch | undefined;
}

const ETSY_STATUS_MAP: Readonly<Record<string, AdapterRemoteState['status']>> = {
  active: 'active',
  sold_out: 'sold',
  inactive: 'paused',
  draft: 'paused',
};
const ETSY_API_BASE_URL = 'https://openapi.etsy.com/v3/application';

export function createEtsyAdapter(config: EtsyAdapterConfig): ChannelAdapter {
  if (!config.apiKey.trim()) throw new ConnectorNotConfiguredError('etsy', 'ETSY_API_KEY');
  if (!config.shopId.trim()) throw new ConnectorNotConfiguredError('etsy', 'ETSY_SHOP_ID');
  const shopBase = `/shops/${encodeURIComponent(config.shopId)}`;
  const etsy = createChannelHttpClient({
    channel: 'etsy',
    baseUrl: ETSY_API_BASE_URL,
    buildAuthHeaders: (token) => ({ Authorization: `Bearer ${token}` }),
    defaultHeaders: { 'x-api-key': config.apiKey },
    fetchImpl: config.fetchImpl,
  });

  return {
    capabilities: CHANNEL_CATALOG.etsy,
    listingPort: buildEtsyListingPort(etsy, shopBase, config.draftOnlyDefault ?? true),
    orderSyncPort: buildEtsyOrderSyncPort(etsy, shopBase),
  };
}

function resolveEtsyTaxonomyId(raw: unknown): number {
  const taxonomyId = Number(raw ?? 1);
  if (!Number.isSafeInteger(taxonomyId) || taxonomyId <= 0) {
    throw new ConnectorPlatformError(
      'etsy',
      'INVALID_TAXONOMY_ID',
      'Etsy taxonomy_id must be a positive integer',
    );
  }
  return taxonomyId;
}

async function createEtsyListing(
  etsy: ChannelHttpClient,
  shopBase: string,
  token: string,
  params: { payload: AdapterListingPayload; forceDraft: boolean },
) {
  const { payload, forceDraft } = params;
  const taxonomyId = resolveEtsyTaxonomyId(payload.categorySpecific?.['taxonomy_id']);
  const data = await etsy.json(token, `${shopBase}/listings`, etsyListingCreatedSchema, {
    method: 'POST',
    body: {
      quantity: 1,
      title: payload.title,
      description: payload.description,
      price: centsToDollarsNumber(payload.priceCents),
      who_made: 'someone_else',
      when_made: 'before_2005',
      taxonomy_id: taxonomyId,
      state: forceDraft ? 'draft' : 'active',
    },
  });
  if (isNullish(data.listing_id)) {
    throw new ConnectorPlatformError(
      'etsy',
      'MISSING_LISTING_ID',
      'Etsy response missing listing_id',
    );
  }
  return {
    externalListingId: String(data.listing_id),
    externalUrl: data.url ?? `https://www.etsy.com/listing/${data.listing_id}`,
  };
}

async function fetchEtsyRemoteState(
  etsy: ChannelHttpClient,
  token: string,
  id: string,
): Promise<AdapterRemoteState> {
  const data = await etsy.jsonOrNull(
    token,
    `/listings/${encodeURIComponent(id)}`,
    etsyRemoteListingSchema,
  );
  if (!data) return { ...NOT_FOUND_REMOTE_STATE };
  return {
    exists: true,
    status: ETSY_STATUS_MAP[data.state ?? ''] ?? 'ended',
    priceCents: fractionToCents(data.price?.amount, data.price?.divisor),
  };
}

function buildEtsyListingPort(
  etsy: ChannelHttpClient,
  shopBase: string,
  draftOnlyDefault: boolean,
): ListingPort {
  const shopListing = (id: string) => `${shopBase}/listings/${encodeURIComponent(id)}`;
  return {
    createListing: (token, payload, options) =>
      createEtsyListing(etsy, shopBase, token, {
        payload,
        forceDraft: options?.draftOnly ?? draftOnlyDefault,
      }),
    updateListing: (token, id, patch) =>
      etsy.mutate(token, 'PATCH', shopListing(id), {
        ...(patch.title ? { title: patch.title } : {}),
        ...(patch.description ? { description: patch.description } : {}),
        ...(!isNullish(patch.priceCents) ? { price: centsToDollarsNumber(patch.priceCents) } : {}),
      }),
    pauseListing: (token, id) =>
      etsy.mutate(token, 'PATCH', shopListing(id), { state: 'inactive' }),
    resumeListing: (token, id) => etsy.mutate(token, 'PATCH', shopListing(id), { state: 'active' }),
    delist: (token, id) => etsy.mutate(token, 'DELETE', `/listings/${encodeURIComponent(id)}`),
    getRemoteState: (token, id) => fetchEtsyRemoteState(etsy, token, id),
  };
}
