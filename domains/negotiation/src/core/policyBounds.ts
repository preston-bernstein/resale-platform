import {
  assertNonNegativeCents,
  computeNetParityGrossCents,
  type FeeSchedule,
} from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { ChannelNegotiationProfile, NegotiationPolicy } from '../types.js';

export const CHANNEL_NEGOTIATION_PROFILES: Readonly<Record<ChannelId, ChannelNegotiationProfile>> =
  Object.fromEntries(
    (Object.keys(CHANNEL_CATALOG) as ChannelId[]).map((channel) => {
      const c = CHANNEL_CATALOG[channel];
      return [
        channel,
        {
          channel,
          level: c.negotiationLevel,
          supportsCounter: c.supportsCounter,
          bindingMode: c.bindingMode,
        },
      ];
    }),
  ) as Record<ChannelId, ChannelNegotiationProfile>;

export interface ChannelPriceBounds {
  askCents: number;
  floorCents: number;
  autoAcceptCents: number | null;
}

export interface EvaluateOfferInput {
  channel: ChannelId;
  buyerOfferCents: number;
  buyerMessage?: string | null | undefined;
  roundCount: number;
  bounds: ChannelPriceBounds;
  policy: NegotiationPolicy;
  feeProfile?: FeeSchedule;
  itemHasActiveReservation?: boolean | undefined;
}

const FIXED_STEP_KEEP_PCT = 95;

/**
 * Derives fee-adjusted channel floor & auto-accept thresholds from canonical
 * inventory bounds + channel fee profile. Never drops below targetNetFloorCents after fees.
 */
export function resolveChannelBounds(params: {
  channel: ChannelId;
  channelAskCents: number;
  canonicalFloorCents: number | null;
  canonicalAutoAcceptCents: number | null;
  targetNetFloorCents: number | null;
  feeProfile?: FeeSchedule;
}): ChannelPriceBounds {
  assertNonNegativeCents(params.channelAskCents, 'channelAskCents');
  assertOptionalNonNegativeCents(params.canonicalFloorCents, 'canonicalFloorCents');
  assertOptionalNonNegativeCents(params.canonicalAutoAcceptCents, 'canonicalAutoAcceptCents');
  assertOptionalNonNegativeCents(params.targetNetFloorCents, 'targetNetFloorCents');

  const fee = params.feeProfile ?? CHANNEL_CATALOG[params.channel].defaultFee;
  const netDerivedFloor = !isNullish(params.targetNetFloorCents)
    ? computeNetParityGrossCents(params.targetNetFloorCents, fee)
    : null;

  const floorCents = Math.max(params.canonicalFloorCents ?? 0, netDerivedFloor ?? 0);

  let autoAcceptCents: number | null = params.canonicalAutoAcceptCents;
  if (!isNullish(autoAcceptCents)) {
    autoAcceptCents =
      floorCents > params.channelAskCents
        ? null
        : Math.min(params.channelAskCents, Math.max(autoAcceptCents, floorCents));
  }

  return {
    askCents: params.channelAskCents,
    floorCents,
    autoAcceptCents,
  };
}

export function computeCounterCents(
  offerCents: number,
  bounds: ChannelPriceBounds,
  strategy: NegotiationPolicy['counterStrategy'],
): number {
  const anchor = bounds.autoAcceptCents ?? bounds.askCents;
  let candidate: number;

  if (strategy === 'firm_at_auto_accept') {
    candidate = anchor;
  } else if (strategy === 'fixed_step_pct') {
    candidate = Math.round((bounds.askCents * FIXED_STEP_KEEP_PCT) / 100);
  } else {
    candidate = Math.ceil((offerCents + anchor) / 2 / 100) * 100;
  }

  // WHY: Outer Math.max enforces the hard floor invariant even if fee-parity pushes floorCents > askCents.
  return Math.max(bounds.floorCents, Math.min(bounds.askCents, candidate));
}

function assertOptionalNonNegativeCents(value: number | null, label: string): void {
  if (!isNullish(value)) assertNonNegativeCents(value, label);
}
