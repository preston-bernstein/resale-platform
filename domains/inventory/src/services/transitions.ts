import type { DbClient } from '#generic/db.js';
import { PreconditionError, unwrap, ValidationError } from '#generic/errors.js';
import { ALLOWED_TRANSITIONS, assertTransitionAllowed } from '../core/transitionRules.js';
import {
  lockItemStatus,
  type SaleFinalization,
  updateItemSold,
  updateItemStatus,
} from '../repo/itemRepo.js';
import type { ItemStatus } from '../types.js';

export { ALLOWED_TRANSITIONS, assertTransitionAllowed, type SaleFinalization };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
  unwrap(assertTransitionAllowed(current, to));

  if (to === 'Sold') {
    if (!sale) {
      throw new PreconditionError(
        'SaleFinalization is required when transitioning to Sold',
        'SALE_FINALIZATION_REQUIRED',
      );
    }
    assertValidSaleFinalization(sale);
    await updateItemSold(tx, itemId, sale);
    return { updated: true };
  }
  await updateItemStatus(tx, itemId, to);
  return { updated: true };
}

function assertValidSaleFinalization(sale: SaleFinalization): void {
  if (!Number.isSafeInteger(sale.salePriceCents) || sale.salePriceCents < 0) {
    throw new ValidationError(`salePriceCents must be a non-negative integer`, {
      salePriceCents: sale.salePriceCents,
    });
  }
  if (!ISO_DATE_RE.test(sale.saleDate) || Number.isNaN(Date.parse(`${sale.saleDate}T00:00:00Z`))) {
    throw new ValidationError(`saleDate must be a valid YYYY-MM-DD date`, {
      saleDate: sale.saleDate,
    });
  }
}
