import type { RoundingMode } from '../generic/money/money.js';
import { type ChannelCatalogEntry, TIER2_CHANNEL_ENTRIES } from './channelCatalogTier2.js';
import { ALL_ITEM_CATEGORIES, type ChannelId, type ItemCategory } from './coreTypes.js';

export type { ChannelCatalogEntry };

/**
 * Single source of truth for static marketplace capability, copy-limit,
 * negotiation-level, binding-mode, and default fee metadata.
 */
export const CHANNEL_CATALOG: Readonly<Record<ChannelId, ChannelCatalogEntry>> = {
  ebay: {
    channel: 'ebay',
    displayName: 'eBay',
    tier: 1,
    executionModes: ['api'],
    defaultMode: 'api',
    supportedCategories: ALL_ITEM_CATEGORIES,
    negotiationLevel: 0,
    supportsCounter: true,
    supportsPause: true,
    bindingMode: 'binding_payment_pending',
    titleLimit: 80,
    photoLimit: 24,
    defaultFee: { feePercentBps: 1325, fixedFeeCents: 40, roundingMode: 'dot_99' },
  },
  reverb: {
    channel: 'reverb',
    displayName: 'Reverb',
    tier: 1,
    executionModes: ['api'],
    defaultMode: 'api',
    supportedCategories: ['music_gear'],
    negotiationLevel: 1,
    supportsCounter: true,
    supportsPause: true,
    bindingMode: 'binding_payment_pending',
    titleLimit: 100,
    photoLimit: 25,
    defaultFee: { feePercentBps: 819, fixedFeeCents: 49, roundingMode: 'nearest_dollar' },
  },
  discogs: {
    channel: 'discogs',
    displayName: 'Discogs',
    tier: 1,
    executionModes: ['api'],
    defaultMode: 'api',
    supportedCategories: ['music_media'],
    negotiationLevel: 0,
    supportsCounter: false,
    supportsPause: true,
    bindingMode: 'binding_payment_pending',
    titleLimit: 120,
    photoLimit: 10,
    defaultFee: { feePercentBps: 900, fixedFeeCents: 49, roundingMode: 'dot_99' },
  },
  etsy: {
    channel: 'etsy',
    displayName: 'Etsy',
    tier: 1,
    executionModes: ['api'],
    defaultMode: 'api',
    supportedCategories: ['book', 'clothing', 'music_media', 'music_gear', 'general'],
    negotiationLevel: 0,
    supportsCounter: true,
    supportsPause: true,
    bindingMode: 'binding_payment_pending',
    titleLimit: 140,
    photoLimit: 10,
    defaultFee: { feePercentBps: 950, fixedFeeCents: 45, roundingMode: 'dot_99' },
  },
  ...TIER2_CHANNEL_ENTRIES,
  fb_marketplace: localAssistedChannel('fb_marketplace', 'Facebook Marketplace', {
    titleLimit: 99,
    photoLimit: 10,
    supportsPause: true,
    executionModes: ['assisted', 'automated'],
  }),
  offerup: localAssistedChannel('offerup', 'OfferUp', { titleLimit: 100, photoLimit: 12 }),
  craigslist: localAssistedChannel('craigslist', 'Craigslist', { titleLimit: 70, photoLimit: 24 }),
  local_cash: localAssistedChannel('local_cash', 'Local Cash', { titleLimit: 100, photoLimit: 12 }),
  other: localAssistedChannel('other', 'Other', {
    titleLimit: 100,
    photoLimit: 12,
    roundingMode: 'exact',
  }),
};

export function isCategoryEligibleForChannel(channel: ChannelId, category: ItemCategory): boolean {
  return CHANNEL_CATALOG[channel].supportedCategories.includes(category);
}

function localAssistedChannel(
  channel: ChannelId,
  displayName: string,
  opts: {
    titleLimit: number;
    photoLimit: number;
    supportsPause?: boolean;
    roundingMode?: RoundingMode;
    executionModes?: readonly ('assisted' | 'automated')[];
  },
): ChannelCatalogEntry {
  return {
    channel,
    displayName,
    tier: 2,
    executionModes: opts.executionModes ?? ['assisted'],
    defaultMode: 'assisted',
    supportedCategories: ALL_ITEM_CATEGORIES,
    negotiationLevel: 3,
    supportsCounter: true,
    supportsPause: opts.supportsPause ?? false,
    bindingMode: 'non_binding',
    titleLimit: opts.titleLimit,
    photoLimit: opts.photoLimit,
    defaultFee: {
      feePercentBps: 0,
      fixedFeeCents: 0,
      roundingMode: opts.roundingMode ?? 'nearest_dollar',
    },
  };
}
