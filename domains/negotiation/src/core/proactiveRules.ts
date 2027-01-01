import { err, ok, type Result, ValidationError } from '#generic/errors.js';
import {
  assertNonNegativeCents,
  DEFAULT_MAX_DISCOUNT_BPS,
  MAX_BASIS_POINTS,
} from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';

const DEFAULT_POSHMARK_SHIPPING_DISCOUNT_CENTS = 212;
const POSHMARK_OTL_KEEP_NUMERATOR = 9;
const POSHMARK_OTL_WHOLE_DOLLAR_DIVISOR = 1000;
const EBAY_MIN_WATCHER_DISCOUNT_BPS = 500;
const EBAY_DEFAULT_WATCHER_DISCOUNT_BPS = 1000;
const EBAY_MIN_WATCHER_KEEP_PCT = 95;

export interface ProactiveOfferCalculation {
  eligible: boolean;
  offeredPriceCents: number | null;
  shippingDiscountCents: number;
  reason: string;
}

interface PoshmarkOtlInput {
  historicalMinOfferedCents: number | null;
  currentAskCents: number;
  channelFloorCents: number;
  shippingDiscountCents?: number | undefined;
}

/**
 * Pure Poshmark OTL calculation: at least 10% below 90-day min reference, whole dollars,
 * and `offeredPriceCents - shippingDiscountCents >= channelFloorCents`.
 */
export function evaluatePoshmarkOtl(params: PoshmarkOtlInput): ProactiveOfferCalculation {
  const shippingDiscountCents = resolveValidatedShippingDiscount(params);
  const referenceCents = !isNullish(params.historicalMinOfferedCents)
    ? Math.min(params.historicalMinOfferedCents, params.currentAskCents)
    : params.currentAskCents;
  const candidateCents =
    Math.floor((referenceCents * POSHMARK_OTL_KEEP_NUMERATOR) / POSHMARK_OTL_WHOLE_DOLLAR_DIVISOR) *
    100;

  if (candidateCents <= 0 || candidateCents - shippingDiscountCents < params.channelFloorCents) {
    return {
      eligible: false,
      offeredPriceCents: null,
      shippingDiscountCents,
      reason: `Next legal Poshmark OTL (${candidateCents}c minus ${shippingDiscountCents}c shipping) breaches channel floor ${params.channelFloorCents}c.`,
    };
  }
  return {
    eligible: true,
    offeredPriceCents: candidateCents,
    shippingDiscountCents,
    reason: `Valid Poshmark OTL (>=10% below 90-day reference ${referenceCents}c, clears floor).`,
  };
}

function computeWatcherOfferCents(
  currentAskCents: number,
  channelFloorCents: number,
  targetDiscountBps?: number,
): Result<number, ValidationError> {
  if (
    targetDiscountBps !== undefined &&
    (!Number.isSafeInteger(targetDiscountBps) || targetDiscountBps < 0)
  ) {
    const message = `targetDiscountBps must be a non-negative integer, got ${targetDiscountBps}`;
    return err(new ValidationError(message, { targetDiscountBps }));
  }
  const discountBps = Math.min(
    DEFAULT_MAX_DISCOUNT_BPS,
    Math.max(EBAY_MIN_WATCHER_DISCOUNT_BPS, targetDiscountBps ?? EBAY_DEFAULT_WATCHER_DISCOUNT_BPS),
  );
  const rawOffer = Math.floor(
    (currentAskCents * (MAX_BASIS_POINTS - discountBps)) / MAX_BASIS_POINTS,
  );
  return ok(Math.max(channelFloorCents, rawOffer));
}

interface EbayWatcherInput {
  hasActiveOffer: boolean;
  currentAskCents: number;
  channelFloorCents: number;
  targetDiscountBps?: number | undefined;
}

/**
 * Pure eBay Sell Negotiation watcher-offer calculation (min 5% discount, clamped to floor).
 */
export function evaluateEbayWatcherOffer(
  params: EbayWatcherInput,
): Result<ProactiveOfferCalculation, ValidationError> {
  assertNonNegativeCents(params.currentAskCents, 'currentAskCents');
  assertNonNegativeCents(params.channelFloorCents, 'channelFloorCents');
  if (params.hasActiveOffer) {
    return ok(ineligibleWatcherOffer('An active eBay watcher offer has not expired yet.'));
  }
  const clamped = computeWatcherOfferCents(
    params.currentAskCents,
    params.channelFloorCents,
    params.targetDiscountBps,
  );
  if (!clamped.ok) return clamped;
  const maxAllowedForMin5Pct = Math.floor(
    (params.currentAskCents * EBAY_MIN_WATCHER_KEEP_PCT) / 100,
  );
  if (clamped.value <= 0 || clamped.value > maxAllowedForMin5Pct) {
    return ok(
      ineligibleWatcherOffer('Minimum 5% eBay watcher discount would breach channel floor.'),
    );
  }
  return ok({
    eligible: true,
    offeredPriceCents: clamped.value,
    shippingDiscountCents: 0,
    reason: `Valid eBay watcher offer (${clamped.value}c, >= floor ${params.channelFloorCents}c).`,
  });
}

function ineligibleWatcherOffer(reason: string): ProactiveOfferCalculation {
  return { eligible: false, offeredPriceCents: null, shippingDiscountCents: 0, reason };
}

function resolveValidatedShippingDiscount(params: PoshmarkOtlInput): number {
  assertNonNegativeCents(params.currentAskCents, 'currentAskCents');
  assertNonNegativeCents(params.channelFloorCents, 'channelFloorCents');
  if (!isNullish(params.historicalMinOfferedCents)) {
    assertNonNegativeCents(params.historicalMinOfferedCents, 'historicalMinOfferedCents');
  }
  const shippingDiscountCents =
    params.shippingDiscountCents ?? DEFAULT_POSHMARK_SHIPPING_DISCOUNT_CENTS;
  assertNonNegativeCents(shippingDiscountCents, 'shippingDiscountCents');
  return shippingDiscountCents;
}
