import { Decimal } from 'decimal.js';
import { isNullish } from '#generic/nullish.js';

export type RoundingMode = 'nearest_dollar' | 'dot_99' | 'exact';

const CENTS_PER_DOLLAR = 100;
const MIN_DOT_99_CENTS = 99;
const HUNDRED = new Decimal(CENTS_PER_DOLLAR);

export function assertNonNegativeCents(value: number, label = 'cents'): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer in cents, got ${value}`);
  }
  return value;
}

export function formatCurrency(cents: number, currency = 'USD', locale = 'en-US'): string {
  const majorUnits = new Decimal(cents).div(HUNDRED).toNumber();
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(majorUnits);
}

export function formatUsd(cents: number): string {
  return formatCurrency(cents, 'USD', 'en-US');
}

export function formatDollarsPlain(cents: number): string {
  return new Decimal(cents).div(HUNDRED).toFixed(2, Decimal.ROUND_HALF_UP);
}

export function centsToDollarsNumber(cents: number): number {
  return new Decimal(cents).div(HUNDRED).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Parses a decimal currency string or number (e.g., "49.95", "1.005", 19.99) into exact
 * integer minor units using base-10 `Decimal`. Returns `null` when missing or non-finite.
 */
export function dollarsToCents(value: string | number | null | undefined): number | null {
  if (isNullish(value)) return null;
  const normalized = typeof value === 'string' ? value.trim() : value;
  if (normalized === '') return null;
  try {
    const dec = new Decimal(normalized);
    if (!dec.isFinite()) return null;
    const cents = dec.mul(HUNDRED).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    return Number.isSafeInteger(cents) ? cents : null;
  } catch {
    return null;
  }
}

/**
 * Converts a fractional minor-unit price (`{ amount, divisor }`) into exact integer cents.
 */
export function fractionToCents(
  amount: number | null | undefined,
  divisor: number | null | undefined,
): number | null {
  if (!Number.isFinite(amount) || !divisor || !Number.isFinite(divisor)) {
    return null;
  }
  const cents = new Decimal(amount as number)
    .mul(HUNDRED)
    .div(divisor)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
  return Number.isSafeInteger(cents) ? cents : null;
}

export function applyRounding(cents: number, mode: RoundingMode): number {
  assertNonNegativeCents(cents, 'cents');
  if (mode === 'exact') return cents;
  const d = new Decimal(cents);
  if (mode === 'nearest_dollar') {
    return d.div(HUNDRED).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).mul(HUNDRED).toNumber();
  }
  // WHY: dot_99 rounds up to next whole dollar minus 1 cent so net payout never drops below input.
  const dollarsCeil = d.plus(1).div(HUNDRED).toDecimalPlaces(0, Decimal.ROUND_CEIL);
  return Math.max(MIN_DOT_99_CENTS, dollarsCeil.mul(HUNDRED).minus(1).toNumber());
}
