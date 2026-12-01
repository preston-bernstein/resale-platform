import type { DbClient } from '#generic/db.js';
import { PreconditionError } from '#generic/errors.js';
import { ALLOWED_TRANSITIONS, assertTransitionAllowed } from '../core/transitionRules.js';
import {
  lockItemStatus,
  type SaleFinalization,
  updateItemSold,
  updateItemStatus,
} from '../repo/itemRepo.js';
import type { ItemStatus } from '../types.js';

export { ALLOWED_TRANSITIONS, assertTransitionAllowed, type SaleFinalization };

export interface ItemStatusTransition {
  itemId: string;
  from: readonly ItemStatus[];
  to: ItemStatus;
  sale?: SaleFinalization;
}

/**
 * Single narrow domain transition seam for `inventory.items.status`.
 * Downstream domains (`listings`, `negotiation`) call this inside an active tenant tx.
 */
export async function transitionItemStatus(
  tx: DbClient,
  transition: ItemStatusTransition,
): Promise<{ updated: true } | { updated: false; currentStatus: ItemStatus | null }> {
  const { itemId, from, to, sale } = transition;
  const current = await lockItemStatus(tx, itemId);
  if (!current || !from.includes(current)) {
    return { updated: false, currentStatus: current };
  }
  assertTransitionAllowed(current, to);

  if (to === 'Sold') {
    if (!sale) {
      throw new PreconditionError(
        'SaleFinalization is required when transitioning to Sold',
        'SALE_FINALIZATION_REQUIRED',
      );
    }
    await updateItemSold(tx, itemId, sale);
    return { updated: true };
  }
  await updateItemStatus(tx, itemId, to);
  return { updated: true };
}
