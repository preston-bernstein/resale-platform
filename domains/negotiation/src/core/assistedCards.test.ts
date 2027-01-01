import { expect, it } from 'vitest';
import { unwrap } from '#generic/errors.js';
import { type AssistedCardInput, buildAssistedDecisionCard } from './assistedCards.js';

const INPUT: AssistedCardInput = {
  channel: 'offerup',
  offerGrossCents: 9_600,
  acquisitionCostCents: 4_000,
  bounds: { askCents: 10_000, autoAcceptCents: 9_500, floorCents: 7_500 },
  policy: {
    offersEnabled: true,
    autoAcceptEnabled: false,
    autoDeclineEnabled: true,
    autoCounterEnabled: false,
    proactiveOffersEnabled: false,
    counterStrategy: 'midpoint',
    maxCounterRounds: 3,
    staleDaysFloorRelaxBps: 0,
  },
};

it('accepts on a local channel even when auto-accept is off in the policy', () => {
  expect(unwrap(buildAssistedDecisionCard(INPUT))).toMatchObject({
    channel: 'offerup',
    bindingMode: 'non_binding',
    nonBindingWarning: true,
    offerGrossCents: 9_600,
    channelFeeCents: 0,
    estimatedNetCents: 9_600,
    estimatedProfitCents: 5_600,
    recommendedAction: 'ACCEPT',
    suggestedCounterCents: undefined,
    cannedLocalReply: 'Deal at $96.00 cash! When can you meet for pickup?',
  });
});

it('counters a mid-band offer even when auto-counter is off in the policy', () => {
  const card = unwrap(buildAssistedDecisionCard({ ...INPUT, offerGrossCents: 8_000 }));
  expect(card.recommendedAction).toBe('COUNTER');
  expect(card.suggestedCounterCents).toBe(8_800);
  expect(card.cannedLocalReply).toBe(
    'Thanks for reaching out! Lowest I can do for local cash pickup today is $88.00.',
  );
});

it('suggests the counter when a buyer note sends the offer to review', () => {
  const card = unwrap(
    buildAssistedDecisionCard({
      ...INPUT,
      offerGrossCents: 8_000,
      buyerMessage: 'Is there a scratch?',
    }),
  );
  expect(card.recommendedAction).toBe('REVIEW');
  expect(card.suggestedCounterCents).toBe(8_800);
  expect(card.cannedLocalReply).toContain('$88.00');
});

it('declines below the floor and names the floor', () => {
  const card = unwrap(buildAssistedDecisionCard({ ...INPUT, offerGrossCents: 4_000 }));
  expect(card.recommendedAction).toBe('DECLINE');
  expect(card.suggestedCounterCents).toBeUndefined();
  expect(card.estimatedProfitCents).toBe(0);
  expect(card.cannedLocalReply).toBe(
    "Thanks for the offer, but I can't go below $75.00 on this one.",
  );
});

it('charges the channel default fee and writes no local reply for eBay', () => {
  const card = unwrap(buildAssistedDecisionCard({ ...INPUT, channel: 'ebay' }));
  expect(card).toMatchObject({
    bindingMode: 'binding_payment_pending',
    nonBindingWarning: false,
    channelFeeCents: 1_312,
    estimatedNetCents: 8_288,
    estimatedProfitCents: 4_288,
  });
  expect(card.cannedLocalReply).toBeUndefined();
});

it('uses a given fee profile instead of the channel default', () => {
  const feeProfile = {
    feePercentBps: 1000,
    fixedFeeCents: 100,
    roundingMode: 'exact' as const,
  };
  const card = unwrap(
    buildAssistedDecisionCard({
      ...INPUT,
      channel: 'ebay',
      feeProfile,
    }),
  );
  expect(card.channelFeeCents).toBe(1_060);
  expect(card.estimatedNetCents).toBe(8_540);
});
