import { addHours } from 'date-fns';
import type { DbClient } from '#generic/db.js';
import { computeDiscountBps, DEFAULT_MAX_DISCOUNT_BPS } from '#generic/money.js';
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
  return evaluateEbayWatcherOffer({
    hasActiveOffer,
    currentAskCents: params.currentAskCents,
    channelFloorCents: params.channelFloorCents,
    targetDiscountBps: params.targetDiscountBps,
  });
}

export function recordOutboundOffer(
  tx: DbClient,
  params: {
    channelListingId: string;
    channel: ChannelId;
    offeredPriceCents: number;
    shippingDiscountCents?: number;
    currentAskCents: number;
    status: 'suggested' | 'sent' | 'skipped_floor';
    externalOfferId?: string | null;
    ttlHours?: number;
  },
): Promise<string> {
  const discountBps = computeDiscountBps(
    params.currentAskCents,
    params.offeredPriceCents,
    DEFAULT_MAX_DISCOUNT_BPS,
  );
  const expiresAtIso =
    params.ttlHours != null ? addHours(new Date(), params.ttlHours).toISOString() : null;
  const sentAtIso = params.status === 'sent' ? new Date().toISOString() : null;

  return insertOutboundOfferRow(tx, {
    channelListingId: params.channelListingId,
    channel: params.channel,
    offeredPriceCents: params.offeredPriceCents,
    shippingDiscountCents: params.shippingDiscountCents ?? 0,
    discountBps,
    externalOfferId: params.externalOfferId ?? null,
    status: params.status,
    expiresAtIso,
    sentAtIso,
  });
}
