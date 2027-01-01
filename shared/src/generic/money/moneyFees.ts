import { Decimal } from 'decimal.js';
import { isNullish } from '#generic/nullish.js';
import { applyRounding, assertNonNegativeCents, type RoundingMode } from './moneyFormat.js';

export interface FeeSchedule {
  /** Percentage fee in basis points (e.g., 2000 = 20.00%, 1325 = 13.25%, 0 = fee-free). */
  feePercentBps: number;
  /** Fixed fee in cents (or flat fee when gross is below `flatFeeBelowCents`). */
  fixedFeeCents: number;
  /** Optional gross-price threshold in cents below which `fixedFeeCents` applies instead of percentage. */
  flatFeeBelowCents?: number;
  roundingMode: RoundingMode;
}

export const MAX_BASIS_POINTS = 10_000;
export const DEFAULT_MAX_DISCOUNT_BPS = 9500;

const CENTS_PER_DOLLAR = 100;
const TEN_THOUSAND = new Decimal(MAX_BASIS_POINTS);

/**
 * Calculates exact base-10 integer-cent fees on a gross price via `Decimal`.
 */
export function computeChannelFeeCents(grossCents: number, fee: FeeSchedule): number {
  assertNonNegativeCents(grossCents, 'grossCents');
  assertValidFeeSchedule(fee);
  if (!isNullish(fee.flatFeeBelowCents) && grossCents < fee.flatFeeBelowCents) {
    return fee.fixedFeeCents;
  }
  const pctFee = new Decimal(grossCents)
    .mul(fee.feePercentBps)
    .div(TEN_THOUSAND)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
  return pctFee + (!isNullish(fee.flatFeeBelowCents) ? 0 : fee.fixedFeeCents);
}

export function computeNetAfterFeesCents(grossCents: number, fee: FeeSchedule): number {
  return grossCents - computeChannelFeeCents(grossCents, fee);
}

/**
 * Computes the clamped discount in basis points (0..maxBps) from `askCents` down to `discountedCents`.
 */
export function computeDiscountBps(
  askCents: number,
  discountedCents: number,
  maxBps = DEFAULT_MAX_DISCOUNT_BPS,
): number {
  if (!Number.isFinite(askCents) || !Number.isFinite(discountedCents) || askCents <= 0) return 0;
  const rawBps = new Decimal(askCents)
    .minus(discountedCents)
    .mul(TEN_THOUSAND)
    .div(askCents)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
  return Math.max(0, Math.min(maxBps, rawBps));
}

function computeRawNetParityGross(targetNetCents: number, fee: FeeSchedule): number {
  const keepBps = TEN_THOUSAND.minus(fee.feePercentBps);
  if (!isNullish(fee.flatFeeBelowCents)) {
    const flatCandidate = targetNetCents + fee.fixedFeeCents;
    if (flatCandidate < fee.flatFeeBelowCents) {
      return flatCandidate;
    }
    const pctGross = new Decimal(targetNetCents)
      .mul(TEN_THOUSAND)
      .div(keepBps)
      .toDecimalPlaces(0, Decimal.ROUND_CEIL)
      .toNumber();
    return Math.max(fee.flatFeeBelowCents, pctGross);
  }
  return new Decimal(targetNetCents)
    .plus(fee.fixedFeeCents)
    .mul(TEN_THOUSAND)
    .div(keepBps)
    .toDecimalPlaces(0, Decimal.ROUND_CEIL)
    .toNumber();
}

/**
 * Computes minimum gross asking/floor price (in cents) so net payout after fees
 * is at least `targetNetCents` using exact base-10 `Decimal` ceiling division.
 */
export function computeNetParityGrossCents(targetNetCents: number, fee: FeeSchedule): number {
  assertNonNegativeCents(targetNetCents, 'targetNetCents');
  assertValidFeeSchedule(fee);

  const rawGross = computeRawNetParityGross(targetNetCents, fee);
  let candidate = applyRounding(rawGross, fee.roundingMode);
  const step = fee.roundingMode === 'exact' ? 1 : CENTS_PER_DOLLAR;
  while (computeNetAfterFeesCents(candidate, fee) < targetNetCents) {
    candidate = applyRounding(candidate + step, fee.roundingMode);
  }
  return candidate;
}

function assertValidFeeSchedule(fee: FeeSchedule): void {
  if (
    !Number.isFinite(fee.feePercentBps) ||
    fee.feePercentBps < 0 ||
    fee.feePercentBps >= MAX_BASIS_POINTS
  ) {
    throw new Error(`Invalid feePercentBps: ${fee.feePercentBps}`);
  }
  assertNonNegativeCents(fee.fixedFeeCents, 'fixedFeeCents');
  if (!isNullish(fee.flatFeeBelowCents)) {
    assertNonNegativeCents(fee.flatFeeBelowCents, 'flatFeeBelowCents');
  }
}
