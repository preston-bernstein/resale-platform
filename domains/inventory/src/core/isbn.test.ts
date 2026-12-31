import { parse as parseCsv } from 'csv-parse/sync';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { UpstreamError, ValidationError } from '#generic/errors.js';
import { lookupBookByIsbn, lookupDiscogsRelease } from '../adapters/catalogLookup.js';
import { renderPairingQrSvg } from '../services/intake.js';
import { exportInventoryCsv, normalizeIsbn, parseInventoryCsv } from './isbn.js';

function valueOrError(run: () => string): unknown {
  try {
    return run();
  } catch (err) {
    return err;
  }
}

describe('domains/inventory/core — CSV formula protection, ISBN, QR & catalog lookup guards', () => {
  it('neutralizes spreadsheet formula prefixes on CSV export and parses cleanly', () => {
    const csv = exportInventoryCsv([
      { title: '=CMD|calc', notes: '+SUM(A1)', price: 2500, safe: 'Normal Book' },
    ]);
    expect(csv).toContain("'=CMD|calc");
    expect(csv).toContain("'+SUM(A1)");
    expect(csv).toContain('2500');
    expect(parseInventoryCsv('title,price\nBook,1000\n')).toEqual([
      { title: 'Book', price: '1000' },
    ]);
    expect(() => normalizeIsbn('0000000001')).toThrow(ValidationError);
  });

  it('rejects unsafe QR pairing URLs and malformed catalog lookup responses', async () => {
    await expect(renderPairingQrSvg('javascript:alert(1)')).rejects.toThrow(ValidationError);
    await expect(renderPairingQrSvg('not-a-url')).rejects.toThrow(ValidationError);
    expect(await renderPairingQrSvg('https://homelab.local/pair/tok')).toContain('<svg');

    const nullFetch: typeof fetch = () =>
      Promise.resolve(
        new Response('null', { status: 200, headers: { 'content-type': 'application/json' } }),
      );
    expect(await lookupBookByIsbn('9780134685991', nullFetch)).toBeNull();
    await expect(lookupDiscogsRelease(123, '   ', undefined, nullFetch)).rejects.toThrow(
      ValidationError,
    );
    await expect(lookupDiscogsRelease(123, 'Resale/1.0', undefined, nullFetch)).rejects.toThrow(
      UpstreamError,
    );
  });
});

it('accepts every 978 ISBN-13 with a correct check digit, or rejects it as out of range', async () => {
  await fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 0, max: 9 }), { minLength: 9, maxLength: 9 }),
      (body) => {
        const digits = [9, 7, 8, ...body];
        const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 1 : 3), 0);
        const isbn = `${digits.join('')}${(10 - (sum % 10)) % 10}`;
        // WHY: isbn3 rejects digit groups that no agency has been assigned.
        const outcome = valueOrError(() => normalizeIsbn(isbn));
        expect(outcome === isbn || outcome instanceof ValidationError).toBe(true);
      },
    ),
  );
});

it('never exports a cell that a spreadsheet would read as a formula', async () => {
  await fc.assert(
    fc.property(fc.array(fc.string(), { minLength: 1, maxLength: 5 }), (cells) => {
      const csv = exportInventoryCsv(cells.map((value) => ({ value })));
      const rows: string[][] = parseCsv(csv, { from_line: 2, relax_column_count: true });
      for (const cell of rows.flat()) expect(cell).not.toMatch(/^[=+\-@\t\r]/);
    }),
  );
});
