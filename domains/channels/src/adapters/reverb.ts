import { isNullish } from '#generic/nullish.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type {
  AdapterListingPayload,
  AdapterRemoteState,
  ChannelAdapter,
  ListingPort,
} from '../types.js';
import { ConnectorPlatformError } from '../types.js';
import {
  type ChannelHttpClient,
  createChannelHttpClient,
  NOT_FOUND_REMOTE_STATE,
} from './httpClient.js';
import { reverbListingCreatedSchema, reverbRemoteListingSchema } from './listingSchemas.js';
import {
  buildReverbOfferPort,
  buildReverbOrderSyncPort,
  reverbPrice,
} from './reverbOffersOrders.js';

export const REVERB_CONDITION_UUIDS: Readonly<Record<string, string>> = {
  'Brand New': '7c3f45de-2ae0-4c81-8400-fdb6b1d74890',
  Mint: 'ac5b9c1e-dc78-466d-b0b3-7cf712967a48',
  Excellent: 'df268ad1-c462-4ba6-b6db-e007e23922ea',
  'Very Good': 'ae4d9114-1bd7-4ec5-a4ba-6653af5ac84d',
  Good: 'f7a3f48c-972a-44c6-b01a-0cd27488d3f6',
  Fair: '98777886-76d0-44c8-865e-bb40e669e934',
  Poor: '6a9dfcad-600b-46c8-9e08-ce6e5057921e',
  'Non Functioning': 'fbf35668-96a0-4baa-bcde-ab18d6b1b329',
};

const REVERB_STATUS_MAP: Readonly<Record<string, AdapterRemoteState['status']>> = {
  live: 'active',
  sold: 'sold',
  draft: 'paused',
};
const REVERB_API_BASE_URLS = {
  sandbox: 'https://sandbox.reverb.com/api',
  production: 'https://api.reverb.com/api',
} as const;
const DEFAULT_REVERB_CONDITION_UUID = 'f7a3f48c-972a-44c6-b01a-0cd27488d3f6';

const listingPath = (id: string) => `/listings/${encodeURIComponent(id)}`;
const endPath = (id: string) => `/my/listings/${encodeURIComponent(id)}/state/end`;

export interface ReverbAdapterConfig {
  sandbox?: boolean;
  fetchImpl?: typeof fetch | undefined;
}

export function createReverbAdapter(config: ReverbAdapterConfig = {}): ChannelAdapter {
  const reverb = createChannelHttpClient({
    channel: 'reverb',
    baseUrl:
      (config.sandbox ?? true) ? REVERB_API_BASE_URLS.sandbox : REVERB_API_BASE_URLS.production,
    buildAuthHeaders: (token) => ({ Authorization: `Bearer ${token}` }),
    defaultHeaders: {
      Accept: 'application/hal+json',
      'Accept-Version': '3.0',
      'Content-Type': 'application/hal+json',
    },
    fetchImpl: config.fetchImpl,
  });

  return {
    capabilities: CHANNEL_CATALOG.reverb,
    listingPort: buildReverbListingPort(reverb),
    negotiationRulesPort: {
      async pushNativeRules(token, id, rules) {
        const res = await reverb.send(token, 'PUT', listingPath(id), {
          offers_enabled: rules.offersEnabled,
        });
        return { applied: res.ok };
      },
    },
    offerApiPort: buildReverbOfferPort(reverb),
    orderSyncPort: buildReverbOrderSyncPort(reverb),
  };
}

function buildReverbListingBody(payload: AdapterListingPayload) {
  const conditionUuid =
    REVERB_CONDITION_UUIDS[payload.conditionLabel] ?? DEFAULT_REVERB_CONDITION_UUID;
  const specs = payload.categorySpecific;
  return {
    title: payload.title,
    description: payload.description,
    make: specs?.['make'] ?? 'Unknown',
    model: specs?.['model'] ?? payload.title,
    condition: { uuid: conditionUuid },
    price: reverbPrice(payload.priceCents),
    offers_enabled: true,
  };
}

async function createReverbListing(
  reverb: ChannelHttpClient,
  token: string,
  payload: AdapterListingPayload,
  options: Parameters<ListingPort['createListing']>[2],
) {
  const created = await reverb.json(token, '/listings', reverbListingCreatedSchema, {
    method: 'POST',
    body: { ...buildReverbListingBody(payload), publish: !options?.draftOnly },
  });
  if (isNullish(created.listing?.id)) {
    throw new ConnectorPlatformError(
      'reverb',
      'MISSING_LISTING_ID',
      'Reverb response missing listing.id',
    );
  }
  return {
    externalListingId: String(created.listing.id),
    externalUrl: created.listing._links?.web?.href,
  };
}

function buildReverbListingPort(reverb: ChannelHttpClient): ListingPort {
  return {
    createListing: (token, payload, options) =>
      createReverbListing(reverb, token, payload, options),
    updateListing: (token, id, patch) =>
      reverb.mutate(token, 'PUT', listingPath(id), {
        ...(patch.title ? { title: patch.title } : {}),
        ...(patch.description ? { description: patch.description } : {}),
        ...(!isNullish(patch.priceCents) ? { price: reverbPrice(patch.priceCents) } : {}),
      }),
    pauseListing: (token, id) => reverb.mutate(token, 'PUT', endPath(id), { reason: 'not_sold' }),
    resumeListing: (token, id) => reverb.mutate(token, 'PUT', listingPath(id), { publish: true }),
    delist: (token, id) => reverb.mutate(token, 'PUT', endPath(id), { reason: 'not_sold' }),
    async getRemoteState(token, id): Promise<AdapterRemoteState> {
      const remote = await reverb.jsonOrNull(token, listingPath(id), reverbRemoteListingSchema);
      if (!remote) return { ...NOT_FOUND_REMOTE_STATE };
      return {
        exists: true,
        status: REVERB_STATUS_MAP[remote.state?.slug ?? ''] ?? 'ended',
        priceCents: remote.price?.amount_cents ?? null,
      };
    },
  };
}
