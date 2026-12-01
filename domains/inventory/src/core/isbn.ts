import { parse as parseCsv } from 'csv-parse/sync';
import { stringify as stringifyCsv } from 'csv-stringify/sync';
import ISBN from 'isbn3';
import { ValidationError } from '#generic/errors.js';

/**
 * Validates ISBN-10 / ISBN-13 check digits using `isbn3` (MIT) and returns
 * canonical 13-digit ISBN-13 without hyphens.
 */
export function normalizeIsbn(raw: string): string {
  const parsed = ISBN.parse(raw);
  if (!parsed?.isValid || !parsed.isbn13) {
    throw new ValidationError(`Invalid ISBN (check digit or length failed): ${raw}`, { isbn: raw });
  }
  return parsed.isbn13;
}

/**
 * Parses an inventory CSV import string safely using `csv-parse` (MIT).
 */
export function parseInventoryCsv(csvText: string): Array<Record<string, string>> {
  return parseCsv<Record<string, string>>(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });
}

/**
 * Exports canonical inventory rows to RFC 4180 CSV using `csv-stringify` (MIT).
 */
export function exportInventoryCsv(rows: ReadonlyArray<Record<string, unknown>>): string {
  return stringifyCsv([...rows], { header: true });
}
