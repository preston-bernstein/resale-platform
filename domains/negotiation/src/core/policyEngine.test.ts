import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { unwrap, ValidationError } from '#generic/errors.js';
import { computeNetAfterFeesCents } from '#generic/money/money.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import { errorOf } from '#test/resultError.js';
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
      rawAuto === null || rawAuto === undefined
        ? null
        : Math.min(askCents, Math.max(floorCents, rawAuto));
    return { askCents, floorCents, autoAcceptCents };
  });

const offerSampleArb = fc.record({
  channel: fc.constantFrom(...ALL_CHANNELS),
  bounds: boundsArb,
  policy: policyArb,
  buyerOfferCents: fc.integer({ min: 0, max: 600_000 }),
  roundCount: fc.integer({ min: 1, max: 6 }),
});

type Decision = ReturnType<typeof decide>;
interface OfferContext {
  bounds: ChannelPriceBounds;
  policy: NegotiationPolicy;
  buyerOfferCents: number;
}

/** Names each price invariant the decision breaks. An empty list means it holds them all. */
function brokenOfferRules(decision: Decision, offer: OfferContext): string[] {
  const { bounds, policy, buyerOfferCents } = offer;
  const rules: [string, boolean][] = [];
  const checkCounter = (cents: number) =>
    rules.push(
      ['counter below floor', cents >= bounds.floorCents],
      ['counter above ask', cents <= bounds.askCents],
      ['counter not above the offer', cents > buyerOfferCents],
    );
  if (decision.action === 'accept') {
    rules.push(
      ['accepted below floor', buyerOfferCents >= bounds.floorCents],
      ['accepted with offers off', policy.offersEnabled],
      ['accepted with auto-accept off', policy.autoAcceptEnabled],
    );
  }
  if (decision.action === 'counter') checkCounter(decision.counterCents ?? Number.NaN);
  if (decision.action === 'manual_review' && decision.suggestedCounterCents !== undefined) {
    checkCounter(decision.suggestedCounterCents);
  }
  return rules.filter(([, holds]) => !holds).map(([name]) => name);
}

it('NEVER accepts an offer below bounds.floorCents and NEVER proposes a counter outside [floorCents, askCents]', async () => {
  await fc.assert(
    fc.property(offerSampleArb, ({ channel, bounds, policy, buyerOfferCents, roundCount }) => {
      const decision = unwrap(
        evaluateOffer({
          channel,
          buyerOfferCents,
          roundCount,
          bounds,
          policy,
        }),
      );

      expect(brokenOfferRules(decision, { bounds, policy, buyerOfferCents })).toEqual([]);
    }),
    { numRuns: 600 },
  );
});

it('ALWAYS escalates to manual_review when itemHasActiveReservation is true', async () => {
  await fc.assert(
    fc.property(
      fc.constantFrom(...ALL_CHANNELS),
      boundsArb,
      policyArb,
      fc.integer({ min: 0, max: 600_000 }),
      (channel, bounds, policy, buyerOfferCents) => {
        const decision = unwrap(
          evaluateOffer({
            channel,
            buyerOfferCents,
            roundCount: 1,
            bounds,
            policy,
            itemHasActiveReservation: true,
          }),
        );
        expect(decision.action).toBe('manual_review');
      },
    ),
    { numRuns: 200 },
  );
});

it('ALWAYS escalates to manual_review when buyer attaches a non-whitespace message', async () => {
  const nonBlankMessageArb = fc
    .string({ minLength: 1, maxLength: 120 })
    .filter((s) => s.trim().length > 0);
  await fc.assert(
    fc.property(offerSampleArb, nonBlankMessageArb, (sample, buyerMessage) => {
      const decision = unwrap(
        evaluateOffer({
          channel: sample.channel,
          buyerOfferCents: sample.buyerOfferCents,
          buyerMessage,
          roundCount: 1,
          bounds: sample.bounds,
          policy: sample.policy,
        }),
      );
      expect(decision.action).toBe('manual_review');
    }),
    { numRuns: 200 },
  );
});

it('NEVER emits action=counter on channels that do not support counter-offers (e.g. Discogs)', async () => {
  const noCounterChannels = ALL_CHANNELS.filter((c) => !CHANNEL_CATALOG[c].supportsCounter);
  await fc.assert(
    fc.property(
      fc.constantFrom(...noCounterChannels),
      boundsArb,
      policyArb,
      fc.integer({ min: 0, max: 600_000 }),
      (channel, bounds, policy, buyerOfferCents) => {
        const decision = unwrap(
          evaluateOffer({
            channel,
            buyerOfferCents,
            roundCount: 1,
            bounds,
            policy,
          }),
        );
        expect(decision.action).not.toBe('counter');
      },
    ),
    { numRuns: 200 },
  );
});

const nullableCentsArb = fc.option(fc.integer({ min: 0, max: 500_000 }), {
  nil: null,
});

it('resolveChannelBounds NEVER clamps floorCents below targetNetFloorCents and keeps autoAccept within [floor, ask]', async () => {
  const inputArb = fc.record({
    channel: fc.constantFrom(...ALL_CHANNELS),
    channelAskCents: fc.integer({ min: 100, max: 500_000 }),
    canonicalFloorCents: nullableCentsArb,
    canonicalAutoAcceptCents: nullableCentsArb,
    targetNetFloorCents: nullableCentsArb,
  });
  await fc.assert(
    fc.property(inputArb, (input) => {
      const { channel, canonicalFloorCents, targetNetFloorCents } = input;
      const bounds = resolveChannelBounds(input);
      expect(bounds.floorCents).toBeGreaterThanOrEqual(canonicalFloorCents ?? 0);
      expect(
        computeNetAfterFeesCents(bounds.floorCents, CHANNEL_CATALOG[channel].defaultFee),
      ).toBeGreaterThanOrEqual(targetNetFloorCents ?? Number.NEGATIVE_INFINITY);
      const outOfRange = [bounds.autoAcceptCents].filter(
        (auto) => typeof auto === 'number' && (auto < bounds.floorCents || auto > bounds.askCents),
      );
      expect(outOfRange).toEqual([]);
    }),
    { numRuns: 300 },
  );
});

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

type OfferInput = Parameters<typeof evaluateOffer>[0];

function decide(overrides: Partial<OfferInput>) {
  return unwrap(
    evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 8_000,
      roundCount: 1,
      bounds: baseBounds,
      policy: basePolicy,
      ...overrides,
    }),
  );
}

function suggestedCounter(decision: ReturnType<typeof decide>): number | undefined {
  return decision.action === 'manual_review' ? decision.suggestedCounterCents : undefined;
}

it('escalates to manual_review for an active reservation or a buyer message', () => {
  const resHold = decide({
    buyerOfferCents: 9_500,
    itemHasActiveReservation: true,
  });
  expect(resHold.action).toBe('manual_review');
  expect(resHold.rationale).toContain('active 1-of-1 reservation');

  const withMsgEbay = decide({ buyerMessage: 'Ships today?' });
  expect(withMsgEbay.action).toBe('manual_review');
  expect(withMsgEbay.rationale).toContain('message');
  expect(suggestedCounter(withMsgEbay)).toBe(8_500);

  const withMsgDiscogs = decide({
    channel: 'discogs',
    buyerMessage: 'Is sleeve split?',
  });
  expect(withMsgDiscogs.action).toBe('manual_review');
  expect(suggestedCounter(withMsgDiscogs)).toBeUndefined();

  // above midpoint anchor -> must NOT suggest a lower counter!
  const withMsgHighOffer = decide({
    buyerOfferCents: 9_500,
    buyerMessage: 'Can you ship today?',
  });
  expect(withMsgHighOffer.action).toBe('manual_review');
  expect(suggestedCounter(withMsgHighOffer)).toBeUndefined();
});

it('declines when offers are disabled and accepts at the auto-accept price', () => {
  const disabled = decide({
    buyerOfferCents: 9_500,
    policy: { ...basePolicy, offersEnabled: false },
  });
  expect(disabled.action).toBe('decline');
  expect(disabled.rationale).toContain('disabled');

  const accepted = decide({ buyerOfferCents: 9_000 });
  expect(accepted.action).toBe('accept');
  expect(accepted.rationale).toContain('$90.00');

  const acceptDisabled = decide({
    buyerOfferCents: 9_000,
    policy: { ...basePolicy, autoAcceptEnabled: false },
  });
  expect(acceptDisabled.action).toBe('manual_review');
  expect(acceptDisabled.rationale).toContain('opt-in disabled');
});

it('declines below the floor band unless auto-decline is disabled', () => {
  const declined = decide({ buyerOfferCents: 6_500 });
  expect(declined.action).toBe('decline');
  expect(declined.rationale).toContain('$5.00');

  const noAutoDecline = { ...basePolicy, autoDeclineEnabled: false };
  const declineDisabled = decide({
    buyerOfferCents: 6_500,
    policy: noAutoDecline,
  });
  expect(declineDisabled.action).toBe('manual_review');
  expect(declineDisabled.rationale).toContain('auto-decline disabled');
  expect(suggestedCounter(declineDisabled)).toBe(7_000);

  const declineDisabledDiscogs = decide({
    channel: 'discogs',
    buyerOfferCents: 6_500,
    policy: noAutoDecline,
  });
  expect(suggestedCounter(declineDisabledDiscogs)).toBeUndefined();
});

it('handles band 2 on Discogs and the midpoint, firm and fixed-step counter strategies', () => {
  const discogsBand2 = decide({ channel: 'discogs' });
  expect(discogsBand2.action).toBe('manual_review');
  expect(discogsBand2.rationale).toContain('discogs does not support counter-offers');

  // exact maxCounterRounds boundary -> still counters; anchor falls back when autoAcceptCents is null
  const midpoint = decide({
    buyerOfferCents: 7_501,
    roundCount: 2,
    bounds: { ...baseBounds, autoAcceptCents: null },
  });
  expect(midpoint).toMatchObject({
    action: 'counter',
    counterCents: 8_800,
    rationale: expect.stringContaining('round 2/2') as string,
  });

  const firm = decide({
    buyerOfferCents: 7_500,
    policy: { ...basePolicy, counterStrategy: 'firm_at_auto_accept' },
  });
  expect(firm).toMatchObject({ action: 'counter', counterCents: 9_000 });

  const stepPct = decide({
    buyerOfferCents: 7_500,
    policy: { ...basePolicy, counterStrategy: 'fixed_step_pct' },
  });
  expect(stepPct).toMatchObject({ action: 'counter', counterCents: 9_500 });
});

it('escalates to manual_review past the round limit or with the manual counter strategy', () => {
  const overRounds = decide({ buyerOfferCents: 7_500, roundCount: 3 });
  expect(overRounds.action).toBe('manual_review');
  expect(overRounds.rationale).toContain('manual decision');
  expect(suggestedCounter(overRounds)).toBe(8_300);

  const manualStrategy = decide({
    buyerOfferCents: 7_500,
    policy: { ...basePolicy, counterStrategy: 'manual' },
  });
  expect(manualStrategy.action).toBe('manual_review');
});

it('resolves channel bounds with fee-derived floor precedence and clamping', () => {
  const resolved = resolveChannelBounds({
    channel: 'poshmark',
    channelAskCents: 10_000,
    canonicalFloorCents: 5_000,
    canonicalAutoAcceptCents: 6_000,
    targetNetFloorCents: 6_000, // gross needed on 20% poshmark = 7500 -> overrides canonical floor & bumps autoAccept
  });
  expect(resolved).toEqual({
    askCents: 10_000,
    floorCents: 7_500,
    autoAcceptCents: 7_500,
  });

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

it('enforces hard floor invariant when floorCents > askCents', () => {
  const highFloorDecision = decide({
    buyerOfferCents: 9_500,
    buyerMessage: 'Quick question',
    bounds: { askCents: 10_000, floorCents: 10_700, autoAcceptCents: null },
  });
  expect(highFloorDecision.action).toBe('manual_review');
  expect(suggestedCounter(highFloorDecision)).toBe(10_700);
});

const VALID_BOUNDS_INPUT = {
  channel: 'ebay',
  channelAskCents: 1000,
  canonicalFloorCents: null,
  canonicalAutoAcceptCents: null,
  targetNetFloorCents: null,
} as const;

it('rejects invalid roundCount and negative cent inputs', () => {
  const rejected = errorOf(
    evaluateOffer({
      channel: 'ebay',
      buyerOfferCents: 8_000,
      roundCount: 0,
      bounds: baseBounds,
      policy: basePolicy,
    }),
  );
  expect(rejected).toBeInstanceOf(ValidationError);
  expect(rejected.message).toMatch(/roundCount/);
  expect(() => resolveChannelBounds({ ...VALID_BOUNDS_INPUT, channelAskCents: -1 })).toThrow(
    /channelAskCents/,
  );
  expect(() => resolveChannelBounds({ ...VALID_BOUNDS_INPUT, canonicalFloorCents: -1 })).toThrow(
    /canonicalFloorCents/,
  );
  expect(() =>
    resolveChannelBounds({
      ...VALID_BOUNDS_INPUT,
      canonicalAutoAcceptCents: -1,
    }),
  ).toThrow(/canonicalAutoAcceptCents/);
  expect(() => resolveChannelBounds({ ...VALID_BOUNDS_INPUT, targetNetFloorCents: -1 })).toThrow(
    /targetNetFloorCents/,
  );
});
