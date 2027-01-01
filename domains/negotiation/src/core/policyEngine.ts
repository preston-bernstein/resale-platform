import { err, ok, type Result, ValidationError } from '#generic/errors.js';
import { computeNetAfterFeesCents, formatUsd } from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { NegotiationPolicy, OfferDecision } from '../types.js';
import {
  CHANNEL_NEGOTIATION_PROFILES,
  type ChannelPriceBounds,
  computeCounterCents,
  type EvaluateOfferInput,
} from './policyBounds.js';

export {
  CHANNEL_NEGOTIATION_PROFILES,
  type ChannelPriceBounds,
  type EvaluateOfferInput,
  resolveChannelBounds,
} from './policyBounds.js';

interface BandContext {
  buyerOfferCents: number;
  bounds: ChannelPriceBounds;
  policy: NegotiationPolicy;
  supportsCounter: boolean;
  estimatedNetCents: number;
}

/**
 * Pure deterministic 4-band offer evaluator.
 */
export function evaluateOffer(params: EvaluateOfferInput): Result<OfferDecision, ValidationError> {
  const { roundCount } = params;
  if (Number.isSafeInteger(roundCount) && roundCount >= 1) return ok(decideOffer(params));
  const message = `roundCount must be a positive integer, got ${roundCount}`;
  return err(new ValidationError(message, { roundCount }));
}

function decideOffer(params: EvaluateOfferInput): OfferDecision {
  const { channel, buyerOfferCents, buyerMessage, roundCount, bounds, policy } = params;
  const fee = params.feeProfile ?? CHANNEL_CATALOG[channel].defaultFee;
  const { supportsCounter } = CHANNEL_NEGOTIATION_PROFILES[channel];
  const estimatedNetCents = computeNetAfterFeesCents(buyerOfferCents, fee);
  const ctx: BandContext = { buyerOfferCents, bounds, policy, supportsCounter, estimatedNetCents };

  return (
    evaluatePreGuards({
      ...ctx,
      buyerMessage,
      itemHasActiveReservation: params.itemHasActiveReservation,
    }) ??
    evaluateAutoAcceptBand(ctx) ??
    evaluateBelowFloorBand(ctx) ??
    evaluateNegotiateBand({ ...ctx, channel, roundCount })
  );
}

function canAutoCounter(policy: NegotiationPolicy, roundCount: number, diff: number): boolean {
  return (
    policy.autoCounterEnabled &&
    policy.counterStrategy !== 'manual' &&
    roundCount <= policy.maxCounterRounds &&
    diff > 0
  );
}

function evaluateNegotiateBand(
  ctx: BandContext & { channel: ChannelId; roundCount: number },
): OfferDecision {
  const { channel, buyerOfferCents, roundCount, bounds, policy, estimatedNetCents } = ctx;
  if (!ctx.supportsCounter) {
    return {
      action: 'manual_review',
      estimatedNetCents,
      rationale: `${channel} does not support counter-offers (accept/decline only). Est. net ${formatUsd(estimatedNetCents)} clears floor.`,
    };
  }
  const counterCents = computeCounterCents(buyerOfferCents, bounds, policy.counterStrategy);
  if (canAutoCounter(policy, roundCount, counterCents - buyerOfferCents)) {
    return {
      action: 'counter',
      counterCents,
      estimatedNetCents,
      rationale: `Offer ${formatUsd(buyerOfferCents)} is in negotiate band (round ${roundCount}/${policy.maxCounterRounds}); countering at ${formatUsd(counterCents)}.`,
    };
  }
  return {
    action: 'manual_review',
    estimatedNetCents,
    ...(counterCents > buyerOfferCents ? { suggestedCounterCents: counterCents } : {}),
    rationale: `Offer ${formatUsd(buyerOfferCents)} clears floor ${formatUsd(bounds.floorCents)} (est. net ${formatUsd(estimatedNetCents)}); ready for manual decision.`,
  };
}

function buildMessageEscalation(ctx: BandContext): OfferDecision {
  const candidate = ctx.supportsCounter
    ? computeCounterCents(ctx.buyerOfferCents, ctx.bounds, ctx.policy.counterStrategy)
    : undefined;
  return {
    action: 'manual_review',
    estimatedNetCents: ctx.estimatedNetCents,
    suggestedCounterCents:
      candidate !== undefined && candidate > ctx.buyerOfferCents ? candidate : undefined,
    rationale: 'Buyer included a message/condition note; escalated to manual review for safety.',
  };
}

function evaluatePreGuards(
  ctx: BandContext & Pick<EvaluateOfferInput, 'buyerMessage' | 'itemHasActiveReservation'>,
): OfferDecision | null {
  if (ctx.itemHasActiveReservation) {
    return {
      action: 'manual_review',
      estimatedNetCents: ctx.estimatedNetCents,
      rationale: 'Item currently has an active 1-of-1 reservation; holding for manual review.',
    };
  }
  if (ctx.buyerMessage && ctx.buyerMessage.trim().length > 0) return buildMessageEscalation(ctx);
  if (!ctx.policy.offersEnabled) {
    return {
      action: 'decline',
      estimatedNetCents: ctx.estimatedNetCents,
      rationale: 'Offers are disabled by policy.',
    };
  }
  return null;
}

function evaluateAutoAcceptBand(ctx: BandContext): OfferDecision | null {
  const { buyerOfferCents, bounds, policy, estimatedNetCents } = ctx;
  const threshold = bounds.autoAcceptCents;
  if (isNullish(threshold) || buyerOfferCents < threshold || buyerOfferCents < bounds.floorCents) {
    return null;
  }
  return policy.autoAcceptEnabled
    ? {
        action: 'accept',
        estimatedNetCents,
        rationale: `Offer ${formatUsd(buyerOfferCents)} meets auto-accept threshold ${formatUsd(threshold)} (est. net ${formatUsd(estimatedNetCents)}).`,
      }
    : {
        action: 'manual_review',
        estimatedNetCents,
        rationale: `Offer ${formatUsd(buyerOfferCents)} meets auto-accept threshold ${formatUsd(threshold)}, but auto-accept is opt-in disabled.`,
      };
}

function evaluateBelowFloorBand(ctx: BandContext): OfferDecision | null {
  const { buyerOfferCents, bounds, policy, supportsCounter, estimatedNetCents } = ctx;
  if (buyerOfferCents >= bounds.floorCents) return null;
  return policy.autoDeclineEnabled
    ? {
        action: 'decline',
        estimatedNetCents,
        rationale: `Offer ${formatUsd(buyerOfferCents)} is below channel floor ${formatUsd(bounds.floorCents)} by ${formatUsd(bounds.floorCents - buyerOfferCents)}.`,
      }
    : {
        action: 'manual_review',
        estimatedNetCents,
        suggestedCounterCents: supportsCounter ? bounds.floorCents : undefined,
        rationale: `Offer ${formatUsd(buyerOfferCents)} is below floor ${formatUsd(bounds.floorCents)}; auto-decline disabled.`,
      };
}
