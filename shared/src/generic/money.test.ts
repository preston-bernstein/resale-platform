import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applyRounding,
  centsToDollarsNumber,
  computeChannelFeeCents,
  computeDiscountBps,
  computeNetAfterFeesCents,
  computeNetParityGrossCents,
  dollarsToCents,
  type FeeSchedule,
  formatCurrency,
  formatDollarsPlain,
  formatUsd,
  fractionToCents,
} from './money.js';

const TIERED_FEE: FeeSchedule = {
  feePercentBps: 2000,
  fixedFeeCents: 295,
  flatFeeBelowCents: 1500,
  roundingMode: 'nearest_dollar',
};

const PERCENT_PLUS_FIXED_FEE: FeeSchedule = {
  feePercentBps: 1325,
  fixedFeeCents: 40,
  roundingMode: 'dot_99',
};

describe('shared/generic/money', () => {
  it('computes integer-cent fees, tiered flat-fee cliffs, rounding, and parsing deterministically', () => {
    // Tiered flat fee under $15 (exact boundary 1499 vs 1500)
    expect(computeChannelFeeCents(1200, TIERED_FEE)).toBe(295);
    expect(computeChannelFeeCents(1499, TIERED_FEE)).toBe(295);
    expect(computeNetAfterFeesCents(1200, TIERED_FEE)).toBe(905);
    expect(computeChannelFeeCents(1500, TIERED_FEE)).toBe(300);
    expect(computeChannelFeeCents(5000, TIERED_FEE)).toBe(1000);

    // Non-tiered percentage + fixed fee
    expect(computeChannelFeeCents(10000, PERCENT_PLUS_FIXED_FEE)).toBe(1365);

    // Tiered flat-fee net-parity exact boundary + cliff counterexamples
    const tieredExact = { ...TIERED_FEE, roundingMode: 'exact' as const };
    expect(computeNetParityGrossCents(1204, tieredExact)).toBe(1499);
    expect(computeNetParityGrossCents(1205, tieredExact)).toBe(1507);
    expect(computeNetParityGrossCents(1205, TIERED_FEE)).toBe(1600);
    expect(
      computeNetParityGrossCents(1250, {
        feePercentBps: 1000,
        fixedFeeCents: 300,
        flatFeeBelowCents: 1500,
        roundingMode: 'exact',
      }),
    ).toBe(1500);
    expect(
      computeNetParityGrossCents(1700, {
        feePercentBps: 2000,
        fixedFeeCents: 295,
        flatFeeBelowCents: 2000,
        roundingMode: 'nearest_dollar',
      }),
    ).toBe(2200);

    // Rounding modes
    expect(applyRounding(1901, 'dot_99')).toBe(1999);
    expect(applyRounding(1999, 'dot_99')).toBe(1999);
    expect(applyRounding(100, 'dot_99')).toBe(199);
    expect(applyRounding(99, 'dot_99')).toBe(99);
    expect(applyRounding(0, 'dot_99')).toBe(99);
    expect(applyRounding(50, 'dot_99')).toBe(99);
    expect(applyRounding(1950, 'nearest_dollar')).toBe(2000);
    expect(applyRounding(1949, 'nearest_dollar')).toBe(1900);
    expect(applyRounding(1949, 'exact')).toBe(1949);

    // Validation guards
    expect(() => applyRounding(-1, 'exact')).toThrow(/cents must be a non-negative integer/);
    expect(() => applyRounding(1.5, 'exact')).toThrow(/cents must be a non-negative integer/);
    expect(() => computeChannelFeeCents(-1, PERCENT_PLUS_FIXED_FEE)).toThrow(/grossCents/);
    expect(() => computeNetParityGrossCents(-1, PERCENT_PLUS_FIXED_FEE)).toThrow(/targetNetCents/);
    for (const invalidBps of [-1, 10000, Number.NaN]) {
      const badFee: FeeSchedule = {
        feePercentBps: invalidBps,
        fixedFeeCents: 0,
        roundingMode: 'exact',
      };
      expect(() => computeChannelFeeCents(1000, badFee)).toThrow(/Invalid feePercentBps/);
      expect(() => computeNetParityGrossCents(1000, badFee)).toThrow(/Invalid feePercentBps/);
    }
    expect(() =>
      computeChannelFeeCents(1000, {
        feePercentBps: 500,
        fixedFeeCents: -1,
        roundingMode: 'exact',
      }),
    ).toThrow(/fixedFeeCents/);
    expect(() =>
      computeChannelFeeCents(1000, {
        feePercentBps: 500,
        fixedFeeCents: 0,
        flatFeeBelowCents: -5,
        roundingMode: 'exact',
      }),
    ).toThrow(/flatFeeBelowCents/);

    // Exact base-10 Decimal.js parsing & formatting
    expect(centsToDollarsNumber(4995)).toBe(49.95);
    expect(dollarsToCents('49.95')).toBe(4995);
    expect(dollarsToCents('  49.95  ')).toBe(4995);
    expect(dollarsToCents('1e25')).toBeNull();
    expect(dollarsToCents(19.99)).toBe(1999);
    expect(dollarsToCents('1.005')).toBe(101);
    expect(dollarsToCents('35.855')).toBe(3586);
    expect(dollarsToCents('2.675')).toBe(268);
    expect(dollarsToCents('')).toBeNull();
    expect(dollarsToCents('   ')).toBeNull();
    expect(dollarsToCents(null)).toBeNull();
    expect(dollarsToCents(Number.POSITIVE_INFINITY)).toBeNull();
    expect(dollarsToCents('Infinity')).toBeNull();
    expect(dollarsToCents('not-a-number')).toBeNull();
    expect(fractionToCents(4995, 100)).toBe(4995);
    expect(fractionToCents(100, 3)).toBe(3333);
    expect(fractionToCents(100, 0)).toBeNull();
    expect(fractionToCents(null, 100)).toBeNull();
    expect(fractionToCents(Number.NaN, 100)).toBeNull();
    expect(fractionToCents(100, Number.POSITIVE_INFINITY)).toBeNull();
    expect(fractionToCents(1e25, 1)).toBeNull();
    // Exact rounding mode steps by 1 cent (never overshooting by $1)
    expect(
      computeNetParityGrossCents(1000, {
        feePercentBps: 1325,
        fixedFeeCents: 40,
        roundingMode: 'exact',
      }),
    ).toBe(1199);
    expect(formatUsd(-1250)).toBe('-$12.50');
    expect(formatCurrency(1999, 'EUR', 'en-US')).toBe('€19.99');

    // Discount bps
    expect(computeDiscountBps(10000, 8000)).toBe(2000);
    expect(computeDiscountBps(10000, 12000)).toBe(0);
    expect(computeDiscountBps(10000, 100)).toBe(9500);
    expect(computeDiscountBps(0, 0)).toBe(0);
    expect(computeDiscountBps(-100, 0)).toBe(0);
    expect(computeDiscountBps(Number.NaN, 100)).toBe(0);
    expect(computeDiscountBps(1000, Number.NaN)).toBe(0);
  });

  it('satisfies round-trip and monotonic discount invariants (fast-check)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000_000 }), (cents) => {
        expect(dollarsToCents(formatDollarsPlain(cents))).toBe(cents);
      }),
      { numRuns: 400 },
    );

    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000_000 }),
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.integer({ min: 100, max: 9500 }),
        (askCents, discountedCents, maxBps) => {
          const bps = computeDiscountBps(askCents, discountedCents, maxBps);
          expect(Number.isInteger(bps)).toBe(true);
          expect(bps).toBeGreaterThanOrEqual(0);
          expect(bps).toBeLessThanOrEqual(maxBps);
        },
      ),
      { numRuns: 300 },
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 500_000 }),
        fc.integer({ min: 0, max: 4000 }),
        fc.integer({ min: 0, max: 500 }),
        fc.option(fc.integer({ min: 500, max: 5000 }), { nil: undefined }),
        fc.constantFrom<'exact' | 'nearest_dollar' | 'dot_99'>('exact', 'nearest_dollar', 'dot_99'),
        (targetNetCents, feePercentBps, fixedFeeCents, flatFeeBelowCents, roundingMode) => {
          const fee: FeeSchedule = {
            feePercentBps,
            fixedFeeCents,
            ...(flatFeeBelowCents !== undefined ? { flatFeeBelowCents } : {}),
            roundingMode,
          };
          const gross = computeNetParityGrossCents(targetNetCents, fee);
          expect(computeNetAfterFeesCents(gross, fee)).toBeGreaterThanOrEqual(targetNetCents);
        },
      ),
      { numRuns: 300 },
    );
  });
});
