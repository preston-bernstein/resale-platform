import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  asBasisPoints,
  asCents,
  asChannelListingId,
  asConnectionId,
  asItemId,
  asReservationId,
  asTenantId,
  type BasisPoints,
  type Brand,
  type Cents,
  type ChannelListingId,
  type ConnectionId,
  type ItemId,
  type ReservationId,
  type TenantId,
} from './coreTypes.js';

describe('shared/product/coreTypes', () => {
  it('validates branded resale UUIDs, cents, and basis points at runtime (fast-check)', async () => {
    await fc.assert(
      fc.property(fc.uuid(), (id) => {
        const tenantId: TenantId = asTenantId(id);
        const itemId: ItemId = asItemId(id);
        const listingId: ChannelListingId = asChannelListingId(id);
        const connId: ConnectionId = asConnectionId(id);
        const resId: ReservationId = asReservationId(id);
        const checkBrand: Brand<string, 'TenantId'> = tenantId;
        expect([checkBrand, itemId, listingId, connId, resId]).toEqual([id, id, id, id, id]);
      }),
      { numRuns: 100 },
    );

    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000_000 }), (n) => {
        const cents: Cents = asCents(n);
        expect(cents).toBe(n);
      }),
      { numRuns: 100 },
    );

    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000 }), (n) => {
        const bps: BasisPoints = asBasisPoints(n);
        expect(bps).toBe(n);
      }),
      { numRuns: 100 },
    );

    expect(() => asTenantId('not-a-uuid')).toThrow(/TenantId/);
    expect(() => asCents(-1)).toThrow(/Cents/);
    expect(() => asCents(12.5)).toThrow(/Cents/);
    expect(() => asBasisPoints(-1)).toThrow(/BasisPoints/);
    expect(() => asBasisPoints(10_001)).toThrow(/BasisPoints/);
  });
});
