import { expect, it } from 'vitest';
import { ValidationError } from '#generic/errors.js';
import { evaluateEbayWatcherOffer } from './proactiveRules.js';

const BASE = {
  hasActiveOffer: false,
  currentAskCents: 10_000,
  channelFloorCents: 0,
};

it('discounts 10% by default', () => {
  expect(evaluateEbayWatcherOffer(BASE)).toEqual({
    eligible: true,
    offeredPriceCents: 9_000,
    shippingDiscountCents: 0,
    reason: 'Valid eBay watcher offer (9000c, >= floor 0c).',
  });
});

it.each([
  [0, 9_500],
  [500, 9_500],
  [2_000, 8_000],
  [9_500, 500],
  [9_999, 500],
])('clamps a target of %i bps', (targetDiscountBps, offered) => {
  const offer = evaluateEbayWatcherOffer({ ...BASE, targetDiscountBps });
  expect(offer.offeredPriceCents).toBe(offered);
});

it('raises the offer to the floor up to 95% of the ask, not beyond', () => {
  const atLimit = evaluateEbayWatcherOffer({
    ...BASE,
    channelFloorCents: 9_500,
  });
  expect(atLimit.offeredPriceCents).toBe(9_500);
  expect(evaluateEbayWatcherOffer({ ...BASE, channelFloorCents: 9_501 })).toEqual({
    eligible: false,
    offeredPriceCents: null,
    shippingDiscountCents: 0,
    reason: 'Minimum 5% eBay watcher discount would breach channel floor.',
  });
});

it('refuses a zero offer', () => {
  expect(evaluateEbayWatcherOffer({ ...BASE, currentAskCents: 0 }).eligible).toBe(false);
});

it('waits while an offer is still active', () => {
  expect(evaluateEbayWatcherOffer({ ...BASE, hasActiveOffer: true })).toEqual({
    eligible: false,
    offeredPriceCents: null,
    shippingDiscountCents: 0,
    reason: 'An active eBay watcher offer has not expired yet.',
  });
});

it.each([-1, 1.5])('rejects a target discount of %s', (targetDiscountBps) => {
  const run = () => evaluateEbayWatcherOffer({ ...BASE, targetDiscountBps });
  expect(run).toThrow(ValidationError);
  expect(run).toThrow(`targetDiscountBps must be a non-negative integer, got ${targetDiscountBps}`);
});

it.each(['currentAskCents', 'channelFloorCents'])('rejects a negative %s by name', (label) => {
  expect(() => evaluateEbayWatcherOffer({ ...BASE, [label]: -1 })).toThrow(`${label} must be`);
});
