import { centsToDollarsNumber, dollarsToCents } from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import {
  type AdapterListingPayload,
  type AdapterRemoteState,
  type ChannelAdapter,
  ConnectorNotConfiguredError,
  ConnectorPlatformError,
  type ListingPort,
} from '../types.js';
import { buildDiscogsOrderSyncPort } from './discogsOrders.js';
import {
  type ChannelHttpClient,
  createChannelHttpClient,
  NOT_FOUND_REMOTE_STATE,
} from './httpClient.js';
import { discogsListingCreatedSchema, discogsRemoteListingSchema } from './listingSchemas.js';

export interface DiscogsAdapterConfig {
  userAgent: string;
  fetchImpl?: typeof fetch | undefined;
}

const GOLDMINE_TO_DISCOGS_LABEL: Readonly<Record<string, string>> = {
  M: 'Mint (M)',
  NM: 'Near Mint (NM or M-)',
  'VG+': 'Very Good Plus (VG+)',
  VG: 'Very Good (VG)',
  'G+': 'Good Plus (G+)',
  G: 'Good (G)',
  F: 'Fair (F)',
  P: 'Poor (P)',
  Generic: 'Generic',
  'Not Graded': 'Not Graded',
  'No Cover': 'No Cover',
};

const DISCOGS_STATUS_MAP: Readonly<Record<string, AdapterRemoteState['status']>> = {
  'For Sale': 'active',
  Draft: 'paused',
  Sold: 'sold',
};
const DISCOGS_API_BASE_URL = 'https://api.discogs.com';
const MIN_DISCOGS_USER_AGENT_LEN = 5;

const listingPath = (id: string) => `/marketplace/listings/${encodeURIComponent(id)}`;
const goldmineLabel = (raw: string) => GOLDMINE_TO_DISCOGS_LABEL[raw] ?? raw;

export function createDiscogsAdapter(config: DiscogsAdapterConfig): ChannelAdapter {
  if (!config.userAgent || config.userAgent.trim().length < MIN_DISCOGS_USER_AGENT_LEN) {
    throw new ConnectorNotConfiguredError('discogs', 'DISCOGS_USER_AGENT');
  }
  const discogs = createChannelHttpClient({
    channel: 'discogs',
    baseUrl: DISCOGS_API_BASE_URL,
    buildAuthHeaders: (token) => ({ Authorization: `Discogs token=${token}` }),
    defaultHeaders: { 'User-Agent': config.userAgent, Accept: 'application/json' },
    fetchImpl: config.fetchImpl,
  });

  return {
    capabilities: CHANNEL_CATALOG.discogs,
    listingPort: buildDiscogsListingPort(discogs),
    negotiationRulesPort: {
      async pushNativeRules(token, id, rules) {
        const res = await discogs.send(token, 'POST', listingPath(id), {
          allow_offers: rules.offersEnabled,
        });
        return { applied: res.ok };
      },
    },
    orderSyncPort: buildDiscogsOrderSyncPort(discogs),
  };
}

function buildDiscogsListingBody(payload: AdapterListingPayload, draftOnly?: boolean) {
  const specs = payload.categorySpecific;
  const releaseNum = Number(specs?.['discogs_release_id']);
  if (!Number.isInteger(releaseNum) || releaseNum <= 0) {
    throw new ConnectorPlatformError(
      'discogs',
      'MISSING_RELEASE_ID',
      'discogs_release_id must be a positive integer',
    );
  }
  const sleeveRaw = specs?.['sleeve_condition'] as string | undefined;
  return {
    release_id: releaseNum,
    condition: goldmineLabel(payload.conditionLabel),
    ...(sleeveRaw ? { sleeve_condition: goldmineLabel(sleeveRaw) } : {}),
    price: centsToDollarsNumber(payload.priceCents),
    comments: payload.description,
    allow_offers: Boolean(specs?.['allow_offers'] ?? true),
    status: draftOnly ? 'Draft' : 'For Sale',
    external_id: payload.itemId,
    ...(payload.locationCode ? { location: payload.locationCode } : {}),
  };
}

async function createDiscogsListing(
  discogs: ChannelHttpClient,
  token: string,
  payload: AdapterListingPayload,
  draftOnly?: boolean,
) {
  const body = buildDiscogsListingBody(payload, draftOnly);
  const data = await discogs.json(token, '/marketplace/listings', discogsListingCreatedSchema, {
    method: 'POST',
    body,
  });
  if (isNullish(data.listing_id)) {
    throw new ConnectorPlatformError(
      'discogs',
      'MISSING_LISTING_ID',
      'Discogs response missing listing_id',
    );
  }
  return {
    externalListingId: String(data.listing_id),
    externalUrl: `https://www.discogs.com/sell/item/${data.listing_id}`,
  };
}

function buildDiscogsListingPort(discogs: ChannelHttpClient): ListingPort {
  return {
    createListing: (token, payload, options) =>
      createDiscogsListing(discogs, token, payload, options?.draftOnly),
    updateListing: (token, id, patch) =>
      discogs.mutate(token, 'POST', listingPath(id), {
        ...(!isNullish(patch.priceCents) ? { price: centsToDollarsNumber(patch.priceCents) } : {}),
        ...(patch.description ? { comments: patch.description } : {}),
      }),
    pauseListing: (token, id) =>
      discogs.mutate(token, 'POST', listingPath(id), { status: 'Draft' }),
    resumeListing: (token, id) =>
      discogs.mutate(token, 'POST', listingPath(id), { status: 'For Sale' }),
    delist: (token, id) => discogs.mutate(token, 'DELETE', listingPath(id)),
    async getRemoteState(token, id): Promise<AdapterRemoteState> {
      const data = await discogs.jsonOrNull(token, listingPath(id), discogsRemoteListingSchema);
      if (!data) return { ...NOT_FOUND_REMOTE_STATE };
      return {
        exists: true,
        status: DISCOGS_STATUS_MAP[data.status ?? ''] ?? 'ended',
        priceCents: dollarsToCents(data.price?.value),
      };
    },
  };
}
