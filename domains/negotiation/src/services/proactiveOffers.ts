import { addHours } from 'date-fns';
import type { DbClient } from '#generic/db.js';
import { unwrap, ValidationError } from '#generic/errors.js';
import {
  assertNonNegativeCents,
  computeDiscountBps,
  DEFAULT_MAX_DISCOUNT_BPS,
} from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import type { ChannelId } from '#product/coreTypes.js';
import {
  evaluateEbayWatcherOffer,
  evaluatePoshmarkOtl,
  type ProactiveOfferCalculation,
} from '../core/proactiveRules.js';
import {
  findPoshmarkMinOtlLast90Days,
  hasActiveEbayWatcherOffer,
  insertOutboundOfferRow,
} from '../repo/ruleRepo.js';

export type { ProactiveOfferCalculation };

/**
 * Computes the next legal Poshmark Offer-to-Likers (OTL) price (at least 10% below 90-day min, at or above floor).
 */
export async function computePoshmarkNextOtl(
  tx: DbClient,
  params: {
    channelListingId: string;
    currentAskCents: number;
    channelFloorCents: number;
    shippingDiscountCents?: number;
  },
): Promise<ProactiveOfferCalculation> {
  const historicalMinOfferedCents = await findPoshmarkMinOtlLast90Days(tx, params.channelListingId);
  return evaluatePoshmarkOtl({
    historicalMinOfferedCents,
    currentAskCents: params.currentAskCents,
    channelFloorCents: params.channelFloorCents,
    shippingDiscountCents: params.shippingDiscountCents,
  });
}

/**
 * Computes a floor-clamped seller-initiated offer for eBay Sell Negotiation API.
 */
export async function computeEbayWatcherOffer(
  tx: DbClient,
  params: {
    channelListingId: string;
    currentAskCents: number;
    channelFloorCents: number;
    targetDiscountBps?: number;
  },
): Promise<ProactiveOfferCalculation> {
  const hasActiveOffer = await hasActiveEbayWatcherOffer(tx, params.channelListingId);
  return unwrap(
    evaluateEbayWatcherOffer({
      hasActiveOffer,
      currentAskCents: params.currentAskCents,
      channelFloorCents: params.channelFloorCents,
      targetDiscountBps: params.targetDiscountBps,
    }),
  );
}

export interface RecordOutboundOfferInput {
  channelListingId: string;
  channel: ChannelId;
  offeredPriceCents: number;
  shippingDiscountCents?: number;
  currentAskCents: number;
  status: 'suggested' | 'sent' | 'skipped_floor';
  externalOfferId?: string | null;
  ttlHours?: number;
}

function validateOutboundOfferInput(params: RecordOutboundOfferInput): number {
  assertNonNegativeCents(params.offeredPriceCents, 'offeredPriceCents');
  assertNonNegativeCents(params.currentAskCents, 'currentAskCents');
  const shippingDiscountCents = params.shippingDiscountCents ?? 0;
  assertNonNegativeCents(shippingDiscountCents, 'shippingDiscountCents');
  if (!isNullish(params.ttlHours) && (!Number.isFinite(params.ttlHours) || params.ttlHours <= 0)) {
    throw new ValidationError(`ttlHours must be a positive finite number, got ${params.ttlHours}`);
  }
  return shippingDiscountCents;
}

export function recordOutboundOffer(
  tx: DbClient,
  params: RecordOutboundOfferInput,
): Promise<string> {
  const shippingDiscountCents = validateOutboundOfferInput(params);
  const discountBps = computeDiscountBps(
    params.currentAskCents,
    params.offeredPriceCents,
    DEFAULT_MAX_DISCOUNT_BPS,
  );
  const expiresAtIso = !isNullish(params.ttlHours)
    ? addHours(new Date(), params.ttlHours).toISOString()
    : null;
  const sentAtIso = params.status === 'sent' ? new Date().toISOString() : null;

  return insertOutboundOfferRow(tx, {
    channelListingId: params.channelListingId,
    channel: params.channel,
    offeredPriceCents: params.offeredPriceCents,
    shippingDiscountCents,
    discountBps,
    externalOfferId: params.externalOfferId ?? null,
    status: params.status,
    expiresAtIso,
    sentAtIso,
  });
}
