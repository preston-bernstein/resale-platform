import type { Result } from '#generic/errors.js';

/** The failure a Result carries; fails the test when the call succeeded. */
export function errorOf<E>(result: Result<unknown, E>): E {
  if (result.ok) throw new Error('expected a failed Result');
  return result.error;
}
