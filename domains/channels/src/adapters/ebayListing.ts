import { type AdapterListingPayload, ConnectorPlatformError } from '../types.js';
import { type PhotoReader, uploadEbayPhotos } from './ebayImages.js';
import { ebayUsdAmount, ebayOfferPath as offerPath } from './ebayOffersOrders.js';
import type { ChannelHttpClient } from './httpClient.js';
import { ebayOfferCreatedSchema, ebayPublishSchema } from './listingSchemas.js';

const EBAY_SKU_PREFIX_LEN = 12;

interface CreateEbayListingParams {
  ebay: ChannelHttpClient;
  sandbox: boolean;
  marketplaceId: string;
  token: string;
  payload: AdapterListingPayload;
  draftOnly?: boolean | undefined;
  images: EbayImageSource;
}

export interface EbayImageSource {
  media: ChannelHttpClient;
  photos: PhotoReader | undefined;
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

function listingImageUrls(
  images: EbayImageSource,
  token: string,
  payload: AdapterListingPayload,
): Promise<string[]> {
  const { media, photos } = images;
  if (!photos) return Promise.resolve([]);
  return uploadEbayPhotos(media, token, { photos, keys: payload.photoKeys });
}

/** Uploads the photos, writes the inventory item, opens an offer and publishes it unless a draft. */
export async function createEbayListing(params: CreateEbayListingParams) {
  const { ebay, sandbox, marketplaceId, token, payload, draftOnly, images } = params;
  const imageUrls = await listingImageUrls(images, token, payload);
  const sku = `ITEM-${payload.itemId.slice(0, EBAY_SKU_PREFIX_LEN)}`;
  await ebay.send(token, 'PUT', `/sell/inventory/v1/inventory_item/${encodeURIComponent(sku)}`, {
    availability: { shipToLocationAvailability: { quantity: 1 } },
    condition: payload.conditionLabel,
    product: {
      title: payload.title,
      description: payload.description,
      ...(imageUrls.length > 0 ? { imageUrls } : {}),
    },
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
