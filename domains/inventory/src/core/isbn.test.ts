import { describe, expect, it } from 'vitest';
import { UpstreamError, ValidationError } from '#generic/errors.js';
import { lookupBookByIsbn, lookupDiscogsRelease } from '../adapters/catalogLookup.js';
import { renderPairingQrSvg } from '../services/intake.js';
import { exportInventoryCsv, normalizeIsbn, parseInventoryCsv } from './isbn.js';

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

    const nullFetch: typeof fetch = async () =>
      new Response('null', { status: 200, headers: { 'content-type': 'application/json' } });
    expect(await lookupBookByIsbn('9780134685991', nullFetch)).toBeNull();
    await expect(lookupDiscogsRelease(123, '   ', undefined, nullFetch)).rejects.toThrow(
      ValidationError,
    );
    await expect(lookupDiscogsRelease(123, 'Resale/1.0', undefined, nullFetch)).rejects.toThrow(
      UpstreamError,
    );
  });
});
