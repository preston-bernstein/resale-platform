import { describe, expect, it } from 'vitest';
import { buildAssistedDecisionCard } from './assistedCards.js';
import { areRulesInSync, computeDesiredNativeRules, resolveRuleSyncStatus } from './nativeRules.js';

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

describe('domains/negotiation/core — nativeRules & assistedCards', () => {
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
    const acceptCard = buildAssistedDecisionCard({
      channel: 'fb_marketplace',
      offerGrossCents: 9_600,
      acquisitionCostCents: 4_000,
      bounds: BOUNDS,
      policy: POLICY,
    });
    expect(acceptCard.recommendedAction).toBe('ACCEPT');
    expect(acceptCard.cannedLocalReply).toContain('Deal at $96.00 cash!');

    const counterCard = buildAssistedDecisionCard({
      channel: 'offerup',
      offerGrossCents: 8_000,
      acquisitionCostCents: 4_000,
      bounds: BOUNDS,
      policy: POLICY,
    });
    expect(counterCard.recommendedAction).toBe('COUNTER');
    expect(counterCard.cannedLocalReply).toContain('Lowest I can do for local cash pickup today');

    const declineCard = buildAssistedDecisionCard({
      channel: 'craigslist',
      offerGrossCents: 4_000,
      acquisitionCostCents: 4_000,
      bounds: BOUNDS,
      policy: POLICY,
    });
    expect(declineCard.recommendedAction).toBe('DECLINE');
    expect(declineCard.cannedLocalReply).toContain("can't go below $75.00");
  });
});
