import { dollarsToCents } from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import { type AdapterRemoteState, type ChannelAdapter, type ListingPort } from '../types.js';
import type { PhotoReader } from './ebayImages.js';
import { createEbayListing, type EbayImageSource } from './ebayListing.js';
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
import { ebayRemoteOfferSchema } from './listingSchemas.js';

export interface EbayAdapterConfig {
  sandbox?: boolean;
  marketplaceId?: string;
  fetchImpl?: typeof fetch | undefined;
  /** Where item photos are read from. Without it, listings go up with no photos. */
  photos?: PhotoReader | undefined;
}

const EBAY_API_BASE_URLS = {
  sandbox: 'https://api.sandbox.ebay.com',
  production: 'https://api.ebay.com',
} as const;
const EBAY_MEDIA_BASE_URLS = {
  sandbox: 'https://apim.sandbox.ebay.com',
  production: 'https://apim.ebay.com',
} as const;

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

  const media = createChannelHttpClient({
    channel: 'ebay',
    baseUrl: sandbox ? EBAY_MEDIA_BASE_URLS.sandbox : EBAY_MEDIA_BASE_URLS.production,
    buildAuthHeaders: (token) => ({ Authorization: `Bearer ${token}` }),
    fetchImpl: config.fetchImpl,
  });

  return {
    capabilities: CHANNEL_CATALOG.ebay,
    listingPort: buildEbayListingPort(ebay, sandbox, marketplaceId, {
      media,
      photos: config.photos,
    }),
    negotiationRulesPort: buildEbayRulesPort(ebay),
    offerApiPort: buildEbayOfferPort(ebay),
    orderSyncPort: buildEbayOrderSyncPort(ebay),
  };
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
  images: EbayImageSource,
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
        images,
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
