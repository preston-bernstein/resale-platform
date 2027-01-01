import { expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { InvalidTransitionError, PreconditionError, ValidationError } from '#generic/errors.js';
import { errorOf } from '#test/resultError.js';
import { assertTransitionAllowed, transitionItemStatus } from './transitions.js';

it('enforces allowed 1-of-1 lifecycle transitions and blocks terminal reversals', () => {
  expect(assertTransitionAllowed('Unlisted', 'Listed').ok).toBe(true);
  expect(assertTransitionAllowed('Listed', 'Sale Pending').ok).toBe(true);
  expect(assertTransitionAllowed('Sale Pending', 'Sold').ok).toBe(true);
  expect(errorOf(assertTransitionAllowed('Sold', 'Listed'))).toBeInstanceOf(InvalidTransitionError);
  expect(errorOf(assertTransitionAllowed('Discarded', 'Unlisted')).message).toMatch(
    /not permitted/,
  );
});

/** A transaction whose status lookup answers `status`, or no row when it is null. */
const mockTx = (status: string | null): DbClient => ({
  query() {
    return Promise.resolve({
      rows: status ? ([{ status }] as never) : [],
      rowCount: status ? 1 : 0,
    });
  },
});

it('returns updated=false on precondition mismatch and requires SaleFinalization for Sold', async () => {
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
