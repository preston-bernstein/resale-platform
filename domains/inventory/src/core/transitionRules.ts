import { err, InvalidTransitionError, ok, type Result } from '#generic/errors.js';
import type { ItemStatus } from '../types.js';

export const ALLOWED_TRANSITIONS: Readonly<Record<ItemStatus, ReadonlySet<ItemStatus>>> = {
  Unlisted: new Set<ItemStatus>(['Listed', 'Donated', 'Discarded']),
  Listed: new Set<ItemStatus>(['Unlisted', 'Sale Pending', 'Removed', 'Donated', 'Discarded']),
  'Sale Pending': new Set<ItemStatus>(['Listed', 'Sold']),
  Sold: new Set<ItemStatus>(),
  Removed: new Set<ItemStatus>(),
  Donated: new Set<ItemStatus>(),
  Discarded: new Set<ItemStatus>(),
};

export function assertTransitionAllowed(
  from: ItemStatus,
  to: ItemStatus,
): Result<undefined, InvalidTransitionError> {
  if (!ALLOWED_TRANSITIONS[from].has(to)) {
    return err(new InvalidTransitionError(from, to));
  }
  return ok(undefined);
}
