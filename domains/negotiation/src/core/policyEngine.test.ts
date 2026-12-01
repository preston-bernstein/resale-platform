import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeNetAfterFeesCents } from '#generic/money.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { NegotiationPolicy } from '../types.js';
import { type ChannelPriceBounds, evaluateOffer, resolveChannelBounds } from './policyEngine.js';

const ALL_CHANNELS = Object.keys(CHANNEL_CATALOG) as ChannelId[];

const policyArb: fc.Arbitrary<NegotiationPolicy> = fc.record({
  offersEnabled: fc.boolean(),
  autoAcceptEnabled: fc.boolean(),
  autoDeclineEnabled: fc.boolean(),
  autoCounterEnabled: fc.boolean(),
  proactiveOffersEnabled: fc.boolean(),
  counterStrategy: fc.constantFrom('midpoint', 'fixed_step_pct', 'firm_at_auto_accept', 'manual'),
  maxCounterRounds: fc.integer({ min: 0, max: 5 }),
  staleDaysFloorRelaxBps: fc.integer({ min: 0, max: 1500 }),
});

const boundsArb: fc.Arbitrary<ChannelPriceBounds> = fc
  .tuple(
    fc.integer({ min: 100, max: 500_000 }),
    fc.integer({ min: 0, max: 500_000 }),
    fc.option(fc.integer({ min: 0, max: 500_000 }), { nil: null }),
  )
  .map(([a, b, rawAuto]) => {
    const askCents = Math.max(a, b, 100);
    const floorCents = Math.min(a, b);
    const autoAcceptCents =
      rawAuto == null ? null : Math.min(askCents, Math.max(floorCents, rawAuto));
    return { askCents, floorCents, autoAcceptCents };
  });

describe('negotiation policyEngine property-based invariants (fast-check)', () => {
  it('NEVER accepts an offer below bounds.floorCents and NEVER proposes a counter outside [floorCents, askCents]', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_CHANNELS),
        boundsArb,
        policyArb,
        fc.integer({ min: 0, max: 600_000 }),
        fc.integer({ min: 1, max: 6 }),
        (channel, bounds, policy, buyerOfferCents, roundCount) => {
          const decision = evaluateOffer({
            channel,
            buyerOfferCents,
            roundCount,
            bounds,
            policy,
          });

          if (decision.action === 'accept') {
            expect(buyerOfferCents).toBeGreaterThanOrEqual(bounds.floorCents);
            expect(policy.offersEnabled).toBe(true);
            expect(policy.autoAcceptEnabled).toBe(true);
          }

          if (decision.action === 'counter') {
            expect(decision.counterCents).toBeDefined();
            expect(decision.counterCents).toBeGreaterThanOrEqual(bounds.floorCents);
            expect(decision.counterCents).toBeLessThanOrEqual(bounds.askCents);
            expect(decision.counterCents).toBeGreaterThan(buyerOfferCents);
          }

          if (decision.action === 'manual_review' && decision.suggestedCounterCents !== undefined) {
            expect(decision.suggestedCounterCents).toBeGreaterThanOrEqual(bounds.floorCents);
            expect(decision.suggestedCounterCents).toBeLessThanOrEqual(bounds.askCents);
            expect(decision.suggestedCounterCents).toBeGreaterThan(buyerOfferCents);
          }
        },
      ),
      { numRuns: 600 },
    );
  });

  it('ALWAYS escalates to manual_review when itemHasActiveReservation is true', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_CHANNELS),
        boundsArb,
        policyArb,
        fc.integer({ min: 0, max: 600_000 }),
        (channel, bounds, policy, buyerOfferCents) => {
          const decision = evaluateOffer({
            channel,
            buyerOfferCents,
            roundCount: 1,
            bounds,
            policy,
            itemHasActiveReservation: true,
          });
          expect(decision.action).toBe('manual_review');
        },
      ),
      { numRuns: 200 },
    );
  });

  it('ALWAYS escalates to manual_review when buyer attaches a non-whitespace message', () => {
    const nonBlankMessageArb = fc
      .string({ minLength: 1, maxLength: 120 })
      .filter((s) => s.trim().length > 0);
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_CHANNELS),
        boundsArb,
        policyArb,
        fc.integer({ min: 0, max: 600_000 }),
        nonBlankMessageArb,
        (channel, bounds, policy, buyerOfferCents, buyerMessage) => {
          const decision = evaluateOffer({
            channel,
            buyerOfferCents,
            buyerMessage,
            roundCount: 1,
            bounds,
            policy,
          });
          expect(decision.action).toBe('manual_review');
        },
      ),
      { numRuns: 200 },
    );
  });

  it('NEVER emits action=counter on channels that do not support counter-offers (e.g. Discogs)', () => {
    const noCounterChannels = ALL_CHANNELS.filter((c) => !CHANNEL_CATALOG[c].supportsCounter);
    fc.assert(
      fc.property(
        fc.constantFrom(...noCounterChannels),
        boundsArb,
        policyArb,
        fc.integer({ min: 0, max: 600_000 }),
        (channel, bounds, policy, buyerOfferCents) => {
          const decision = evaluateOffer({
            channel,
            buyerOfferCents,
            roundCount: 1,
            bounds,
            policy,
          });
          expect(decision.action).not.toBe('counter');
        },
      ),
      { numRuns: 200 },
    );
  });

  it('resolveChannelBounds NEVER clamps floorCents below targetNetFloorCents and keeps autoAccept within [floor, ask]', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_CHANNELS),
        fc.integer({ min: 100, max: 500_000 }),
        fc.option(fc.integer({ min: 0, max: 500_000 }), { nil: null }),
        fc.option(fc.integer({ min: 0, max: 500_000 }), { nil: null }),
        fc.option(fc.integer({ min: 0, max: 500_000 }), { nil: null }),
        (
          channel,
          channelAskCents,
          canonicalFloorCents,
          canonicalAutoAcceptCents,
          targetNetFloorCents,
        ) => {
          const bounds = resolveChannelBounds({
            channel,
            channelAskCents,
            canonicalFloorCents,
            canonicalAutoAcceptCents,
            targetNetFloorCents,
          });
          expect(bounds.floorCents).toBeGreaterThanOrEqual(canonicalFloorCents ?? 0);
          if (targetNetFloorCents != null) {
            expect(
              computeNetAfterFeesCents(bounds.floorCents, CHANNEL_CATALOG[channel].defaultFee),
            ).toBeGreaterThanOrEqual(targetNetFloorCents);
          }
          if (bounds.autoAcceptCents != null) {
            expect(bounds.autoAcceptCents).toBeGreaterThanOrEqual(bounds.floorCents);
            expect(bounds.autoAcceptCents).toBeLessThanOrEqual(bounds.askCents);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe('negotiation policyEngine deterministic branch & rationale coverage', () => {
  const basePolicy: NegotiationPolicy = {
    offersEnabled: true,
    autoAcceptEnabled: true,
    autoDeclineEnabled: true,
    autoCounterEnabled: true,
    proactiveOffersEnabled: false,
    counterStrategy: 'midpoint',
    maxCounterRounds: 2,
    staleDaysFloorRelaxBps: 0,
  };
  const baseBounds: ChannelPriceBounds = {
    askCents: 10_000,
    floorCents: 7_000,
    autoAcceptCents: 9_000,
  };

  it('covers all pre-guards, bands, counter strategies, round limits, and rationales', () => {
    const resHold = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 9_500,
      roundCount: 1,
      bounds: baseBounds,
      policy: basePolicy,
      itemHasActiveReservation: true,
    });
    expect(resHold.action).toBe('manual_review');
    expect(resHold.rationale).toContain('active 1-of-1 reservation');

    const withMsgEbay = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 8_000,
      buyerMessage: 'Ships today?',
      roundCount: 1,
      bounds: baseBounds,
      policy: basePolicy,
    });
    expect(withMsgEbay.action).toBe('manual_review');
    expect(withMsgEbay.rationale).toContain('message');
    if (withMsgEbay.action === 'manual_review') {
      expect(withMsgEbay.suggestedCounterCents).toBe(8_500);
    }

    const withMsgDiscogs = evaluateOffer({
      channel: 'discogs',
      buyerOfferCents: 8_000,
      buyerMessage: 'Is sleeve split?',
      roundCount: 1,
      bounds: baseBounds,
      policy: basePolicy,
    });
    expect(withMsgDiscogs.action).toBe('manual_review');
    if (withMsgDiscogs.action === 'manual_review') {
      expect(withMsgDiscogs.suggestedCounterCents).toBeUndefined();
    }

    const disabled = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 9_500,
      roundCount: 1,
      bounds: baseBounds,
      policy: { ...basePolicy, offersEnabled: false },
    });
    expect(disabled.action).toBe('decline');
    expect(disabled.rationale).toContain('disabled');

    const accepted = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 9_000,
      roundCount: 1,
      bounds: baseBounds,
      policy: basePolicy,
    });
    expect(accepted.action).toBe('accept');
    expect(accepted.rationale).toContain('$90.00');

    const acceptDisabled = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 9_000,
      roundCount: 1,
      bounds: baseBounds,
      policy: { ...basePolicy, autoAcceptEnabled: false },
    });
    expect(acceptDisabled.action).toBe('manual_review');
    expect(acceptDisabled.rationale).toContain('opt-in disabled');

    const declined = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 6_500,
      roundCount: 1,
      bounds: baseBounds,
      policy: basePolicy,
    });
    expect(declined.action).toBe('decline');
    expect(declined.rationale).toContain('$5.00');

    const declineDisabled = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 6_500,
      roundCount: 1,
      bounds: baseBounds,
      policy: { ...basePolicy, autoDeclineEnabled: false },
    });
    expect(declineDisabled.action).toBe('manual_review');
    expect(declineDisabled.rationale).toContain('auto-decline disabled');
    if (declineDisabled.action === 'manual_review') {
      expect(declineDisabled.suggestedCounterCents).toBe(7_000);
    }

    const declineDisabledDiscogs = evaluateOffer({
      channel: 'discogs',
      buyerOfferCents: 6_500,
      roundCount: 1,
      bounds: baseBounds,
      policy: { ...basePolicy, autoDeclineEnabled: false },
    });
    if (declineDisabledDiscogs.action === 'manual_review') {
      expect(declineDisabledDiscogs.suggestedCounterCents).toBeUndefined();
    }

    // Band 2 counter strategies + Discogs + round limit + anchor fallback when autoAcceptCents is null
    const discogsBand2 = evaluateOffer({
      channel: 'discogs',
      buyerOfferCents: 8_000,
      roundCount: 1,
      bounds: baseBounds,
      policy: basePolicy,
    });
    expect(discogsBand2.action).toBe('manual_review');
    expect(discogsBand2.rationale).toContain('discogs does not support counter-offers');

    const midpoint = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 7_501,
      roundCount: 2, // exact maxCounterRounds boundary -> still counters
      bounds: { ...baseBounds, autoAcceptCents: null },
      policy: basePolicy,
    });
    expect(midpoint.action).toBe('counter');
    if (midpoint.action === 'counter') {
      expect(midpoint.counterCents).toBe(8_800);
      expect(midpoint.rationale).toContain('round 2/2');
    }

    const firm = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 7_500,
      roundCount: 1,
      bounds: baseBounds,
      policy: { ...basePolicy, counterStrategy: 'firm_at_auto_accept' },
    });
    expect(firm.action).toBe('counter');
    if (firm.action === 'counter') expect(firm.counterCents).toBe(9_000);

    const stepPct = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 7_500,
      roundCount: 1,
      bounds: baseBounds,
      policy: { ...basePolicy, counterStrategy: 'fixed_step_pct' },
    });
    expect(stepPct.action).toBe('counter');
    if (stepPct.action === 'counter') expect(stepPct.counterCents).toBe(9_500);

    const overRounds = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 7_500,
      roundCount: 3,
      bounds: baseBounds,
      policy: basePolicy,
    });
    expect(overRounds.action).toBe('manual_review');
    expect(overRounds.rationale).toContain('manual decision');
    if (overRounds.action === 'manual_review') {
      expect(overRounds.suggestedCounterCents).toBe(8_300);
    }

    const manualStrategy = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 7_500,
      roundCount: 1,
      bounds: baseBounds,
      policy: { ...basePolicy, counterStrategy: 'manual' },
    });
    expect(manualStrategy.action).toBe('manual_review');

    // resolveChannelBounds exact fee-derived floor precedence & clamping
    const resolved = resolveChannelBounds({
      channel: 'poshmark',
      channelAskCents: 10_000,
      canonicalFloorCents: 5_000,
      canonicalAutoAcceptCents: 6_000,
      targetNetFloorCents: 6_000, // gross needed on 20% poshmark = 7500 -> overrides canonical floor & bumps autoAccept
    });
    expect(resolved).toEqual({ askCents: 10_000, floorCents: 7_500, autoAcceptCents: 7_500 });
    const withMsgHighOffer = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 9_500, // above midpoint anchor -> must NOT suggest a lower counter!
      buyerMessage: 'Can you ship today?',
      roundCount: 1,
      bounds: baseBounds,
      policy: basePolicy,
    });
    expect(withMsgHighOffer.action).toBe('manual_review');
    if (withMsgHighOffer.action === 'manual_review') {
      expect(withMsgHighOffer.suggestedCounterCents).toBeUndefined();
    }

    const equalFloorAsk = resolveChannelBounds({
      channel: 'local_cash',
      channelAskCents: 10_000,
      canonicalFloorCents: 10_000,
      canonicalAutoAcceptCents: 10_000,
      targetNetFloorCents: null,
    });
    expect(equalFloorAsk).toEqual({
      askCents: 10_000,
      floorCents: 10_000,
      autoAcceptCents: 10_000,
    });

    const floorAboveAsk = resolveChannelBounds({
      channel: 'poshmark',
      channelAskCents: 10_000,
      canonicalFloorCents: null,
      canonicalAutoAcceptCents: 9_500,
      targetNetFloorCents: 8_500, // needs 10700 gross > 10000 ask -> disables autoAccept
    });
    expect(floorAboveAsk.floorCents).toBeGreaterThan(10_000);
    expect(floorAboveAsk.autoAcceptCents).toBeNull();
  });

  it('enforces hard floor invariant when floorCents > askCents and rejects invalid inputs', () => {
    const highFloorDecision = evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 9_500,
      buyerMessage: 'Quick question',
      roundCount: 1,
      bounds: { askCents: 10_000, floorCents: 10_700, autoAcceptCents: null },
      policy: basePolicy,
    });
    expect(highFloorDecision.action).toBe('manual_review');
    if (highFloorDecision.action === 'manual_review') {
      expect(highFloorDecision.suggestedCounterCents).toBe(10_700);
    }

    expect(() =>
      evaluateOffer({
        channel: 'ebay',
        buyerOfferCents: 8_000,
        roundCount: 0,
        bounds: baseBounds,
        policy: basePolicy,
      }),
    ).toThrow(/roundCount/);
    expect(() =>
      resolveChannelBounds({
        channel: 'ebay',
        channelAskCents: -1,
        canonicalFloorCents: null,
        canonicalAutoAcceptCents: null,
        targetNetFloorCents: null,
      }),
    ).toThrow(/channelAskCents/);
    expect(() =>
      resolveChannelBounds({
        channel: 'ebay',
        channelAskCents: 1000,
        canonicalFloorCents: -1,
        canonicalAutoAcceptCents: null,
        targetNetFloorCents: null,
      }),
    ).toThrow(/canonicalFloorCents/);
    expect(() =>
      resolveChannelBounds({
        channel: 'ebay',
        channelAskCents: 1000,
        canonicalFloorCents: null,
        canonicalAutoAcceptCents: -1,
        targetNetFloorCents: null,
      }),
    ).toThrow(/canonicalAutoAcceptCents/);
    expect(() =>
      resolveChannelBounds({
        channel: 'ebay',
        channelAskCents: 1000,
        canonicalFloorCents: null,
        canonicalAutoAcceptCents: null,
        targetNetFloorCents: -1,
      }),
    ).toThrow(/targetNetFloorCents/);
  });
});
