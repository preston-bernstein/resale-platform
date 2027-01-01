import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import { createCatalogOnlyAdapter } from '../adapters/assisted.js';
import { createDiscogsAdapter } from '../adapters/discogs.js';
import { createEbayAdapter } from '../adapters/ebay.js';
import type { PhotoReader } from '../adapters/ebayImages.js';
import { createEtsyAdapter } from '../adapters/etsy.js';
import { createReverbAdapter } from '../adapters/reverb.js';
import type { ChannelAdapter } from '../types.js';

export interface RegistryOptions {
  ebaySandbox?: boolean;
  reverbSandbox?: boolean;
  discogsUserAgent?: string;
  etsyApiKey?: string;
  etsyShopId?: string;
  fetchImpl?: typeof fetch;
  photos?: PhotoReader;
}

function buildEbay(options: RegistryOptions): ChannelAdapter {
  return createEbayAdapter({
    sandbox: options.ebaySandbox ?? true,
    fetchImpl: options.fetchImpl,
    photos: options.photos,
  });
}

export function createChannelRegistry(
  options: RegistryOptions = {},
): ReadonlyMap<ChannelId, ChannelAdapter> {
  const map = new Map<ChannelId, ChannelAdapter>();
  map.set('ebay', buildEbay(options));
  map.set(
    'reverb',
    createReverbAdapter({ sandbox: options.reverbSandbox ?? true, fetchImpl: options.fetchImpl }),
  );
  map.set(
    'discogs',
    createDiscogsAdapter({
      userAgent: options.discogsUserAgent ?? 'ResalePlatform/1.0 (+https://homelab.local)',
      fetchImpl: options.fetchImpl,
    }),
  );
  if (options.etsyApiKey && options.etsyShopId) {
    map.set(
      'etsy',
      createEtsyAdapter({
        apiKey: options.etsyApiKey,
        shopId: options.etsyShopId,
        draftOnlyDefault: true,
        fetchImpl: options.fetchImpl,
      }),
    );
  }
  registerTier2CatalogAdapters(map);
  return map;
}

function registerTier2CatalogAdapters(map: Map<ChannelId, ChannelAdapter>): void {
  for (const entry of Object.values(CHANNEL_CATALOG)) {
    if (entry.tier === 2 && !map.has(entry.channel)) {
      map.set(entry.channel, createCatalogOnlyAdapter(entry.channel));
    }
  }
}
