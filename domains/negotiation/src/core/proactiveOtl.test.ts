import { expect, it } from 'vitest';
import { evaluatePoshmarkOtl } from './proactiveRules.js';

const BASE = {
  historicalMinOfferedCents: null,
  currentAskCents: 10_000,
  channelFloorCents: 0,
};

it('offers 90% of the ask in whole dollars with the default shipping discount', () => {
  expect(evaluatePoshmarkOtl(BASE)).toEqual({
    eligible: true,
    offeredPriceCents: 9_000,
    shippingDiscountCents: 212,
    reason: 'Valid Poshmark OTL (>=10% below 90-day reference 10000c, clears floor).',
  });
  expect(evaluatePoshmarkOtl({ ...BASE, currentAskCents: 9_999 }).offeredPriceCents).toBe(8_900);
});

it.each([
  [8_000, 7_200],
  [12_000, 9_000],
])('uses the lower of history %i and the ask', (historicalMinOfferedCents, offered) => {
  const offer = evaluatePoshmarkOtl({ ...BASE, historicalMinOfferedCents });
  expect(offer.offeredPriceCents).toBe(offered);
});

it('allows a net exactly at the floor and refuses one cent below it', () => {
  expect(evaluatePoshmarkOtl({ ...BASE, channelFloorCents: 8_788 }).eligible).toBe(true);
  expect(evaluatePoshmarkOtl({ ...BASE, channelFloorCents: 8_789 })).toEqual({
    eligible: false,
    offeredPriceCents: null,
    shippingDiscountCents: 212,
    reason: 'Next legal Poshmark OTL (9000c minus 212c shipping) breaches channel floor 8789c.',
  });
});

it('refuses a zero offer even when the floor and shipping are zero', () => {
  const offer = evaluatePoshmarkOtl({
    ...BASE,
    currentAskCents: 100,
    shippingDiscountCents: 0,
  });
  expect(offer.eligible).toBe(false);
  expect(offer.offeredPriceCents).toBeNull();
});

it.each([
  ['currentAskCents', { currentAskCents: -1 }],
  ['channelFloorCents', { channelFloorCents: -1 }],
  ['historicalMinOfferedCents', { historicalMinOfferedCents: -1 }],
  ['shippingDiscountCents', { shippingDiscountCents: -1 }],
])('rejects a negative %s by name', (label, bad) => {
  expect(() => evaluatePoshmarkOtl({ ...BASE, ...bad })).toThrow(`${label} must be`);
});
