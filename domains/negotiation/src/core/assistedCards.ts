import { ok, type Result, type ValidationError } from '#generic/errors.js';
import {
  computeChannelFeeCents,
  computeNetAfterFeesCents,
  type FeeSchedule,
  formatUsd,
} from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { BindingMode, NegotiationPolicy, OfferDecision } from '../types.js';
import { CHANNEL_NEGOTIATION_PROFILES, type ChannelPriceBounds } from './policyBounds.js';
import { evaluateOffer } from './policyEngine.js';

export interface AssistedDecisionCard {
  channel: ChannelId;
  bindingMode: BindingMode;
  nonBindingWarning: boolean;
  offerGrossCents: number;
  channelFeeCents: number;
  estimatedNetCents: number;
  estimatedProfitCents: number;
  recommendedAction: 'ACCEPT' | 'COUNTER' | 'DECLINE' | 'REVIEW';
  suggestedCounterCents?: number | undefined;
  rationale: string;
  cannedLocalReply?: string | undefined;
}

const LOCAL_NEGOTIATION_LEVEL = 3;

const ACTION_LABEL_MAP = {
  accept: 'ACCEPT',
  counter: 'COUNTER',
  decline: 'DECLINE',
  manual_review: 'REVIEW',
} as const;

export interface AssistedCardInput {
  channel: ChannelId;
  offerGrossCents: number;
  acquisitionCostCents: number;
  bounds: ChannelPriceBounds;
  policy: NegotiationPolicy;
  feeProfile?: FeeSchedule;
  buyerMessage?: string | null;
}

/**
 * Generates an instant Level 2 / Level 3 Assisted Decision Card showing exact
 * net payout after channel fees vs. acquisition cost & floor, plus binding warnings.
 */
export function buildAssistedDecisionCard(
  params: AssistedCardInput,
): Result<AssistedDecisionCard, ValidationError> {
  const fee = params.feeProfile ?? CHANNEL_CATALOG[params.channel].defaultFee;
  const decision = evaluateCardOffer(params, fee);
  return decision.ok ? ok(buildCard(params, fee, decision.value)) : decision;
}

function buildCard(
  params: AssistedCardInput,
  fee: FeeSchedule,
  decision: OfferDecision,
): AssistedDecisionCard {
  const profile = CHANNEL_NEGOTIATION_PROFILES[params.channel];
  const channelFeeCents = computeChannelFeeCents(params.offerGrossCents, fee);
  const estimatedNetCents = computeNetAfterFeesCents(params.offerGrossCents, fee);
  const recommendedAction = ACTION_LABEL_MAP[decision.action];
  const suggestedCounterCents = extractSuggestedCounter(decision);
  return {
    channel: params.channel,
    bindingMode: profile.bindingMode,
    nonBindingWarning: profile.bindingMode === 'non_binding',
    offerGrossCents: params.offerGrossCents,
    channelFeeCents,
    estimatedNetCents,
    estimatedProfitCents: estimatedNetCents - params.acquisitionCostCents,
    recommendedAction,
    suggestedCounterCents,
    rationale: decision.rationale,
    cannedLocalReply: buildCannedLocalReply({
      level: profile.level,
      recommendedAction,
      offerGrossCents: params.offerGrossCents,
      floorCents: params.bounds.floorCents,
      suggestedCounterCents,
    }),
  };
}

function buildCannedLocalReply(params: {
  level: number;
  recommendedAction: AssistedDecisionCard['recommendedAction'];
  offerGrossCents: number;
  floorCents: number;
  suggestedCounterCents?: number | undefined;
}): string | undefined {
  if (params.level !== LOCAL_NEGOTIATION_LEVEL) return undefined;
  if (params.recommendedAction === 'ACCEPT') {
    return `Deal at ${formatUsd(params.offerGrossCents)} cash! When can you meet for pickup?`;
  }
  if (!isNullish(params.suggestedCounterCents)) {
    return `Thanks for reaching out! Lowest I can do for local cash pickup today is ${formatUsd(params.suggestedCounterCents)}.`;
  }
  return `Thanks for the offer, but I can't go below ${formatUsd(params.floorCents)} on this one.`;
}

function extractSuggestedCounter(decision: OfferDecision): number | undefined {
  if (decision.action === 'counter') return decision.counterCents;
  if (decision.action === 'manual_review') return decision.suggestedCounterCents;
  return undefined;
}

function evaluateCardOffer(params: AssistedCardInput, fee: FeeSchedule) {
  return evaluateOffer({
    channel: params.channel,
    buyerOfferCents: params.offerGrossCents,
    buyerMessage: params.buyerMessage,
    roundCount: 1,
    bounds: params.bounds,
    policy: { ...params.policy, autoAcceptEnabled: true, autoCounterEnabled: true },
    feeProfile: fee,
  });
}
