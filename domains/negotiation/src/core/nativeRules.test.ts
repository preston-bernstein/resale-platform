import { expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { unwrap, ValidationError } from '#generic/errors.js';
import { errorOf } from '#test/resultError.js';
import { ingestInboundOffer } from '../services/offerEngine.js';
import { recordOutboundOffer } from '../services/proactiveOffers.js';
import {
  acquireItemReservation,
  startLocalPickupReservation,
  upgradeReservationToPaymentPending,
} from '../services/reservations.js';
import { buildAssistedDecisionCard } from './assistedCards.js';
import { areRulesInSync, computeDesiredNativeRules, resolveRuleSyncStatus } from './nativeRules.js';
import { evaluateEbayWatcherOffer, evaluatePoshmarkOtl } from './proactiveRules.js';

const BOUNDS = {
  askCents: 10_000,
  autoAcceptCents: 9_500,
  floorCents: 7_500,
  minNetCents: 7_000,
};

const POLICY = {
  offersEnabled: true,
  autoAcceptEnabled: true,
  autoDeclineEnabled: true,
  autoCounterEnabled: true,
  proactiveOffersEnabled: false,
  counterStrategy: 'midpoint' as const,
  maxCounterRounds: 3,
  staleDaysFloorRelaxBps: 0,
};

it('computes Level 0 rules for reverb, disabled offers, unsupported channels, and sync status', () => {
  expect(computeDesiredNativeRules('reverb', true, BOUNDS)).toMatchObject({
    channel: 'reverb',
    offersEnabled: true,
    supportMode: 'api_push',
  });
  expect(computeDesiredNativeRules('ebay', false, BOUNDS)).toMatchObject({
    offersEnabled: false,
    autoAcceptCents: null,
    autoDeclineCents: null,
  });
  expect(computeDesiredNativeRules('mercari', false, BOUNDS).autoDeclineCents).toBeNull();
  expect(computeDesiredNativeRules('etsy', false, BOUNDS).maxDiscountPct).toBe(0);
  expect(computeDesiredNativeRules('craigslist', true, BOUNDS).supportMode).toBe('unsupported');

  const ebayDesired = computeDesiredNativeRules('ebay', true, BOUNDS);
  expect(areRulesInSync(null, ebayDesired)).toBe(false);
  expect(resolveRuleSyncStatus('unsupported', false)).toBe('unsupported');
  expect(resolveRuleSyncStatus('api_push', true)).toBe('in_sync');
  expect(resolveRuleSyncStatus('assisted_hint', false)).toBe('awaiting_manual');
  expect(resolveRuleSyncStatus('api_push', false)).toBe('pending_push');
});

it('builds local pickup canned replies for ACCEPT, COUNTER, and DECLINE offers', () => {
  const acceptCard = unwrap(
    buildAssistedDecisionCard({
      channel: 'fb_marketplace',
      offerGrossCents: 9_600,
      acquisitionCostCents: 4_000,
      bounds: BOUNDS,
      policy: POLICY,
    }),
  );
  expect(acceptCard.recommendedAction).toBe('ACCEPT');
  expect(acceptCard.cannedLocalReply).toContain('Deal at $96.00 cash!');

  const counterCard = unwrap(
    buildAssistedDecisionCard({
      channel: 'offerup',
      offerGrossCents: 8_000,
      acquisitionCostCents: 4_000,
      bounds: BOUNDS,
      policy: POLICY,
    }),
  );
  expect(counterCard.recommendedAction).toBe('COUNTER');
  expect(counterCard.cannedLocalReply).toContain('Lowest I can do for local cash pickup today');

  const declineCard = unwrap(
    buildAssistedDecisionCard({
      channel: 'craigslist',
      offerGrossCents: 4_000,
      acquisitionCostCents: 4_000,
      bounds: BOUNDS,
      policy: POLICY,
    }),
  );
  expect(declineCard.recommendedAction).toBe('DECLINE');
  expect(declineCard.cannedLocalReply).toContain("can't go below $75.00");
});

it('guards proactive rules against invalid inputs', () => {
  expect(
    unwrap(
      evaluateEbayWatcherOffer({
        hasActiveOffer: false,
        currentAskCents: 0,
        channelFloorCents: 0,
      }),
    ).eligible,
  ).toBe(false);
  expect(
    errorOf(
      evaluateEbayWatcherOffer({
        hasActiveOffer: false,
        currentAskCents: 10_000,
        channelFloorCents: 5_000,
        targetDiscountBps: Number.NaN,
      }),
    ),
  ).toBeInstanceOf(ValidationError);
  expect(() =>
    evaluatePoshmarkOtl({
      historicalMinOfferedCents: -1,
      currentAskCents: 10_000,
      channelFloorCents: 5_000,
    }),
  ).toThrow(/non-negative integer/);
});

const noopTx: DbClient = {
  query() {
    return Promise.resolve({ rows: [], rowCount: 0 });
  },
};

it('guards reservations and outbound offers against invalid inputs', async () => {
  await expect(
    acquireItemReservation(noopTx, {
      itemId: 'i1',
      channel: 'ebay',
      kind: 'local_pickup',
      agreedPriceCents: 5000,
      expiresAt: new Date('invalid'),
    }),
  ).rejects.toThrow(ValidationError);
  expect(() => upgradeReservationToPaymentPending(noopTx, 'r1', 0)).toThrow(ValidationError);
  await expect(
    startLocalPickupReservation(noopTx, {
      itemId: 'i1',
      channel: 'local_cash',
      agreedPriceCents: 5000,
      buyerLabel: '   ',
    }),
  ).rejects.toThrow(ValidationError);
  expect(() =>
    recordOutboundOffer(noopTx, {
      channelListingId: 'cl1',
      channel: 'ebay',
      offeredPriceCents: 4000,
      currentAskCents: 5000,
      status: 'suggested',
      ttlHours: -2,
    }),
  ).toThrow(ValidationError);
});

it('guards inbound offer ingestion against invalid inputs', async () => {
  await expect(
    ingestInboundOffer(noopTx, {
      itemId: 'i1',
      channelListingId: 'cl1',
      channel: 'ebay',
      externalThreadId: '   ',
      buyerHandle: 'buyer1',
      bindingMode: 'binding_instant',
      buyerOfferCents: 5000,
      estimatedNetCents: 4200,
      idempotencyKey: 'k1',
    }),
  ).rejects.toThrow(ValidationError);
});
