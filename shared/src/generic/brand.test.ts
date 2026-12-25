import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { brandIntRange, brandNonNegativeInt, brandUuid } from './brand.js';

describe('shared/generic/brand', () => {
  it('validates UUIDs, non-negative safe integers, and bounded integer ranges', async () => {
    await fc.assert(
      fc.property(fc.uuid(), (id) => {
        expect(brandUuid(id, 'TestId')).toBe(id.toLowerCase());
      }),
      { numRuns: 50 },
    );

    expect(brandNonNegativeInt(0, 'Amount')).toBe(0);
    expect(brandNonNegativeInt(500, 'Amount')).toBe(500);
    expect(() => brandNonNegativeInt(-1, 'Amount')).toThrow(/Amount must be a non-negative/);
    expect(() => brandNonNegativeInt(1.5, 'Amount')).toThrow(/Amount must be a non-negative/);

    expect(brandIntRange(0, 0, 10_000, 'Bps')).toBe(0);
    expect(brandIntRange(10_000, 0, 10_000, 'Bps')).toBe(10_000);
    expect(() => brandIntRange(-1, 0, 10_000, 'Bps')).toThrow(/Bps must be a safe integer in/);
    expect(() => brandIntRange(10_001, 0, 10_000, 'Bps')).toThrow(/Bps must be a safe integer in/);
    expect(() => brandIntRange(5.5, 0, 10_000, 'Bps')).toThrow(/Bps must be a safe integer in/);
    expect(() => brandIntRange(5, 10, 0, 'Bps')).toThrow(/Bps must be a safe integer in/);
    expect(() => brandIntRange(Number.MAX_SAFE_INTEGER + 10, 0, Infinity, 'Bps')).toThrow(
      /Bps must be a safe integer in/,
    );
  });
});
