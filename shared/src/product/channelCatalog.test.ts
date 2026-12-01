import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeNetAfterFeesCents, computeNetParityGrossCents } from '../generic/money.js';
import { CHANNEL_CATALOG, isCategoryEligibleForChannel } from './channelCatalog.js';
import { ALL_ITEM_CATEGORIES, type ChannelId } from './coreTypes.js';

const ALL_CHANNELS = Object.keys(CHANNEL_CATALOG) as ChannelId[];

describe('shared/product/channelCatalog', () => {
  it('maintains structural and business invariants across all 15 channels', () => {
    const expectedChannels: ChannelId[] = [
      'ebay',
      'reverb',
      'discogs',
      'etsy',
      'poshmark',
      'mercari',
      'depop',
      'grailed',
      'swappa',
      'vinted',
      'fb_marketplace',
      'offerup',
      'craigslist',
      'local_cash',
      'other',
    ];
    expect([...ALL_CHANNELS].sort()).toEqual([...expectedChannels].sort());

    for (const ch of expectedChannels) {
      const spec = CHANNEL_CATALOG[ch];
      expect(spec.channel).toBe(ch);
      expect(spec.titleLimit).toBeGreaterThan(0);
      expect(spec.photoLimit).toBeGreaterThan(0);
      expect(spec.defaultFee.feePercentBps).toBeGreaterThanOrEqual(0);
      expect(spec.defaultFee.feePercentBps).toBeLessThan(10000);
      expect(spec.supportedCategories.length).toBeGreaterThan(0);
      for (const cat of spec.supportedCategories) {
        expect(ALL_ITEM_CATEGORIES).toContain(cat);
      }
    }

    expect(CHANNEL_CATALOG.discogs.supportsCounter).toBe(false);
    expect(CHANNEL_CATALOG.depop.bindingMode).toBe('non_binding');
    expect(CHANNEL_CATALOG.fb_marketplace.bindingMode).toBe('non_binding');
    expect(CHANNEL_CATALOG.offerup.bindingMode).toBe('non_binding');
    expect(CHANNEL_CATALOG.craigslist.bindingMode).toBe('non_binding');
    expect(isCategoryEligibleForChannel('discogs', 'music_media')).toBe(true);
    expect(isCategoryEligibleForChannel('discogs', 'clothing')).toBe(false);
    expect(isCategoryEligibleForChannel('reverb', 'music_gear')).toBe(true);
    expect(isCategoryEligibleForChannel('swappa', 'electronics')).toBe(true);
  });

  it('guarantees net-parity gross pricing never yields less than targetNetCents across all 15 channels (fast-check)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_CHANNELS),
        fc.integer({ min: 0, max: 5_000_000 }),
        (channel, targetNetCents) => {
          const fee = CHANNEL_CATALOG[channel].defaultFee;
          const gross = computeNetParityGrossCents(targetNetCents, fee);
          const net = computeNetAfterFeesCents(gross, fee);
          expect(Number.isInteger(gross)).toBe(true);
          expect(gross).toBeGreaterThanOrEqual(targetNetCents);
          expect(net).toBeGreaterThanOrEqual(targetNetCents);
        },
      ),
      { numRuns: 500 },
    );
  });
});
