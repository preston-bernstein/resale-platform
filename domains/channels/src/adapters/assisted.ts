import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { ChannelAdapter } from '../types.js';

/**
 * Capability-only adapter backed directly by `CHANNEL_CATALOG` for native-first
 * Tier 2 fashion/general marketplaces and local cash classifieds with no public API.
 */
export function createCatalogOnlyAdapter(channel: ChannelId): ChannelAdapter {
  return { capabilities: CHANNEL_CATALOG[channel] };
}

export const poshmarkAdapter: ChannelAdapter = createCatalogOnlyAdapter('poshmark');
export const mercariAdapter: ChannelAdapter = createCatalogOnlyAdapter('mercari');
export const depopAdapter: ChannelAdapter = createCatalogOnlyAdapter('depop');
export const grailedAdapter: ChannelAdapter = createCatalogOnlyAdapter('grailed');
export const swappaAdapter: ChannelAdapter = createCatalogOnlyAdapter('swappa');
export const vintedAdapter: ChannelAdapter = createCatalogOnlyAdapter('vinted');

export const fbMarketplaceAdapter: ChannelAdapter = createCatalogOnlyAdapter('fb_marketplace');
export const offerUpAdapter: ChannelAdapter = createCatalogOnlyAdapter('offerup');
export const craigslistAdapter: ChannelAdapter = createCatalogOnlyAdapter('craigslist');
