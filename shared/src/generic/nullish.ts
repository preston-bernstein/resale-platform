/** True for `null` and `undefined`, the two values `== null` matches; `===` checks keep lint and behavior exact. */
export function isNullish(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

/** `value || fallback` for strings: an empty string takes the fallback too, which `??` would keep. */
export function orIfEmpty<F>(value: string | null | undefined, fallback: F): string | F {
  if (value) return value;
  return fallback;
}
