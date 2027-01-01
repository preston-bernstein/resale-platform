import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { unwrap } from '#generic/errors.js';
import { evaluateEbayWatcherOffer, evaluatePoshmarkOtl } from './proactiveRules.js';

const cents = fc.integer({ min: 0, max: 100_000_000 });

it('never offers a Poshmark OTL below the floor or above 90% of the ask', async () => {
  await fc.assert(
    fc.property(cents, cents, cents, (currentAskCents, channelFloorCents, shipping) => {
      const offer = evaluatePoshmarkOtl({
        historicalMinOfferedCents: null,
        currentAskCents,
        channelFloorCents,
        shippingDiscountCents: shipping,
      });
      if (offer.offeredPriceCents === null) return;
      expect(offer.offeredPriceCents - shipping).toBeGreaterThanOrEqual(channelFloorCents);
      expect(offer.offeredPriceCents * 10).toBeLessThanOrEqual(currentAskCents * 9);
    }),
  );
});

it('keeps an eBay watcher offer between the floor and 95% of the ask', async () => {
  await fc.assert(
    fc.property(cents, cents, fc.nat(20_000), (currentAskCents, channelFloorCents, bps) => {
      const offer = unwrap(
        evaluateEbayWatcherOffer({
          hasActiveOffer: false,
          currentAskCents,
          channelFloorCents,
          targetDiscountBps: bps,
        }),
      );
      if (offer.offeredPriceCents === null) return;
      expect(offer.offeredPriceCents).toBeGreaterThanOrEqual(channelFloorCents);
      expect(offer.offeredPriceCents * 100).toBeLessThanOrEqual(currentAskCents * 95);
    }),
  );
});
