import { describe, expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { InvalidTransitionError, PreconditionError, ValidationError } from '#generic/errors.js';
import { assertTransitionAllowed, transitionItemStatus } from './transitions.js';

describe('domains/inventory/transitions', () => {
  it('enforces allowed 1-of-1 lifecycle transitions and blocks terminal reversals', () => {
    expect(() => assertTransitionAllowed('Unlisted', 'Listed')).not.toThrow();
    expect(() => assertTransitionAllowed('Listed', 'Sale Pending')).not.toThrow();
    expect(() => assertTransitionAllowed('Sale Pending', 'Sold')).not.toThrow();
    expect(() => assertTransitionAllowed('Sold', 'Listed')).toThrow(InvalidTransitionError);
    expect(() => assertTransitionAllowed('Discarded', 'Unlisted')).toThrow(/not permitted/);
  });

  it('returns updated=false on precondition mismatch and requires SaleFinalization for Sold', async () => {
    const mockTx = (status: string | null): DbClient => ({
      async query() {
        return { rows: status ? ([{ status }] as never) : [], rowCount: status ? 1 : 0 };
      },
    });

    expect(
      await transitionItemStatus(mockTx('Sold'), {
        itemId: 'item-1',
        from: ['Listed'],
        to: 'Sale Pending',
      }),
    ).toEqual({ updated: false, currentStatus: 'Sold' });
    expect(
      await transitionItemStatus(mockTx(null), {
        itemId: 'item-1',
        from: ['Listed'],
        to: 'Sale Pending',
      }),
    ).toEqual({
      updated: false,
      currentStatus: null,
    });
    await expect(
      transitionItemStatus(mockTx('Sale Pending'), {
        itemId: 'item-1',
        from: ['Sale Pending'],
        to: 'Sold',
      }),
    ).rejects.toThrow(PreconditionError);
    await expect(
      transitionItemStatus(mockTx('Sale Pending'), {
        itemId: 'item-1',
        from: ['Sale Pending'],
        to: 'Sold',
        sale: { salePriceCents: -100, salePlatform: 'ebay', saleDate: '2026-12-01' },
      }),
    ).rejects.toThrow(ValidationError);
    await expect(
      transitionItemStatus(mockTx('Sale Pending'), {
        itemId: 'item-1',
        from: ['Sale Pending'],
        to: 'Sold',
        sale: { salePriceCents: 1000, salePlatform: 'ebay', saleDate: '2026-99-99' },
      }),
    ).rejects.toThrow(ValidationError);
  });
});
