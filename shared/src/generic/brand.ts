import { assertUuid } from './db.js';

declare const BRAND: unique symbol;

/** Nominal brand wrapper (Prickles T1) preventing accidental mixing of structurally identical primitives. */
export type Brand<T, B extends string> = T & { readonly [BRAND]: B };

export function brandUuid<B extends string>(value: string, label: B): Brand<string, B> {
  return assertUuid(value, label) as Brand<string, B>;
}

export function brandNonNegativeInt<B extends string>(value: number, label: B): Brand<number, B> {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative safe integer, got ${value}`);
  }
  return value as Brand<number, B>;
}

export function brandIntRange<B extends string>(
  value: number,
  min: number,
  max: number,
  label: B,
): Brand<number, B> {
  if (min > max || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${label} must be a safe integer in [${min}, ${max}], got ${value}`);
  }
  return value as Brand<number, B>;
}
