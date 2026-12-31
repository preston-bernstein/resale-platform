import { dollarsToCents } from '#generic/money.js';
import { isNullish } from '#generic/nullish.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import {
  type AdapterListingPayload,
  type AdapterRemoteState,
  type ChannelAdapter,
  ConnectorPlatformError,
  type ListingPort,
} from '../types.js';
import {
  buildEbayOfferPort,
  buildEbayOrderSyncPort,
  buildEbayRulesPort,
  ebayOfferPath,
  ebayUsdAmount,
} from './ebayOffersOrders.js';
import {
  type ChannelHttpClient,
  createChannelHttpClient,
  NOT_FOUND_REMOTE_STATE,
} from './httpClient.js';
import {
  ebayOfferCreatedSchema,
  ebayPublishSchema,
  ebayRemoteOfferSchema,
} from './listingSchemas.js';

export interface EbayAdapterConfig {
  sandbox?: boolean;
  marketplaceId?: string;
  fetchImpl?: typeof fetch | undefined;
}

interface CreateEbayListingParams {
  ebay: ChannelHttpClient;
  sandbox: boolean;
  marketplaceId: string;
  token: string;
  payload: AdapterListingPayload;
  draftOnly?: boolean | undefined;
}

const EBAY_API_BASE_URLS = {
  sandbox: 'https://api.sandbox.ebay.com',
  production: 'https://api.ebay.com',
} as const;
const EBAY_SKU_PREFIX_LEN = 12;

const offerPath = ebayOfferPath;

export function createEbayAdapter(config: EbayAdapterConfig = {}): ChannelAdapter {
  const sandbox = config.sandbox ?? true;
  const marketplaceId = config.marketplaceId ?? 'EBAY_US';
  const ebay = createChannelHttpClient({
    channel: 'ebay',
    baseUrl: sandbox ? EBAY_API_BASE_URLS.sandbox : EBAY_API_BASE_URLS.production,
    buildAuthHeaders: (token) => ({ Authorization: `Bearer ${token}` }),
    defaultHeaders: { 'X-EBAY-C-MARKETPLACE-ID': marketplaceId },
    fetchImpl: config.fetchImpl,
  });

  return {
    capabilities: CHANNEL_CATALOG.ebay,
    listingPort: buildEbayListingPort(ebay, sandbox, marketplaceId),
    negotiationRulesPort: buildEbayRulesPort(ebay),
    offerApiPort: buildEbayOfferPort(ebay),
    orderSyncPort: buildEbayOrderSyncPort(ebay),
  };
}

async function publishEbayOffer(
  ebay: ChannelHttpClient,
  token: string,
  offerId: string,
  sandbox: boolean,
) {
  const pub = await ebay.json(token, `${offerPath(offerId)}/publish`, ebayPublishSchema, {
    method: 'POST',
  });
  const listingId = pub.listingId ?? offerId;
  const host = sandbox ? 'sandbox.ebay.com' : 'www.ebay.com';
  return { externalListingId: offerId, externalUrl: `https://${host}/itm/${listingId}` };
}

async function createEbayListing(params: CreateEbayListingParams) {
  const { ebay, sandbox, marketplaceId, token, payload, draftOnly } = params;
  const sku = `ITEM-${payload.itemId.slice(0, EBAY_SKU_PREFIX_LEN)}`;
  await ebay.send(token, 'PUT', `/sell/inventory/v1/inventory_item/${encodeURIComponent(sku)}`, {
    availability: { shipToLocationAvailability: { quantity: 1 } },
    condition: payload.conditionLabel,
    product: { title: payload.title, description: payload.description },
  });
  const { offerId } = await ebay.json(token, '/sell/inventory/v1/offer', ebayOfferCreatedSchema, {
    method: 'POST',
    body: {
      sku,
      marketplaceId,
      format: 'FIXED_PRICE',
      pricingSummary: { price: ebayUsdAmount(payload.priceCents) },
    },
  });
  if (!offerId) {
    throw new ConnectorPlatformError(
      'ebay',
      'MISSING_OFFER_ID',
      'eBay offer response missing offerId',
    );
  }
  return draftOnly
    ? { externalListingId: offerId }
    : publishEbayOffer(ebay, token, offerId, sandbox);
}

async function fetchEbayRemoteState(
  ebay: ChannelHttpClient,
  token: string,
  id: string,
): Promise<AdapterRemoteState> {
  const data = await ebay.jsonOrNull(token, offerPath(id), ebayRemoteOfferSchema);
  if (!data) return { ...NOT_FOUND_REMOTE_STATE };
  let status: AdapterRemoteState['status'] = 'ended';
  if (data.status === 'PUBLISHED') status = data.availableQuantity === 0 ? 'paused' : 'active';
  return { exists: true, status, priceCents: dollarsToCents(data.pricingSummary?.price?.value) };
}

function buildEbayListingPort(
  ebay: ChannelHttpClient,
  sandbox: boolean,
  marketplaceId: string,
): ListingPort {
  return {
    createListing: (token, payload, options) =>
      createEbayListing({
        ebay,
        sandbox,
        marketplaceId,
        token,
        payload,
        draftOnly: options?.draftOnly,
      }),
    updateListing: (token, id, patch) =>
      ebay.mutate(token, 'PUT', offerPath(id), {
        ...(!isNullish(patch.priceCents)
          ? { pricingSummary: { price: ebayUsdAmount(patch.priceCents) } }
          : {}),
        ...(patch.description ? { listingDescription: patch.description } : {}),
      }),
    pauseListing: (token, id) => ebay.mutate(token, 'PUT', offerPath(id), { availableQuantity: 0 }),
    resumeListing: (token, id) =>
      ebay.mutate(token, 'PUT', offerPath(id), { availableQuantity: 1 }),
    delist: (token, id) => ebay.mutate(token, 'POST', `${offerPath(id)}/withdraw`),
    getRemoteState: (token, id) => fetchEbayRemoteState(ebay, token, id),
  };
}
