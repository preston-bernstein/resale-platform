import { expect, it } from 'vitest';
import {
  type ExportableInventoryItem,
  neutralizeCsvCell,
  renderInventoryCsv,
} from './csvExport.js';

const FULL: ExportableInventoryItem = {
  id: 'item-1',
  internal_sku: 'SKU-1',
  category: 'clothing',
  title: 'Denim jacket',
  description: 'Blue, size M',
  status: 'Listed',
  acquisition_cost_cents: 405,
  listing_price_cents: 5000,
  floor_price_cents: 3050,
  location_code: 'A-3',
  photo_count: 4,
};

const BARE: ExportableInventoryItem = {
  ...FULL,
  id: 'item-2',
  internal_sku: null,
  title: '=Sum',
  description: null,
  status: 'Sold',
  listing_price_cents: null,
  floor_price_cents: null,
  location_code: null,
  photo_count: 0,
};

it('renders the generic pack with dollars, blanks, and neutralized cells', () => {
  expect(renderInventoryCsv([FULL, BARE], 'generic')).toEqual({
    filename: 'resale-generic.csv',
    rowCount: 2,
    csv: [
      'sku,title,description,category,status,price_usd,floor_usd,cost_usd,bin_location,photo_count',
      'SKU-1,Denim jacket,"Blue, size M",clothing,Listed,50.00,30.50,4.05,A-3,4',
      "item-2,'=Sum,,clothing,Sold,,,4.05,,0",
      '',
    ].join('\n'),
  });
});

it('renders the Poshmark pack with a fee-inclusive whole-dollar price', () => {
  expect(renderInventoryCsv([FULL, BARE], 'poshmark')).toEqual({
    filename: 'resale-poshmark.csv',
    rowCount: 2,
    csv: [
      'Title,Description,Category,Subcategory,Size,Brand,Color,Listing Price,Original Price,SKU',
      'Denim jacket,"Blue, size M",clothing,,,,,63,63,SKU-1',
      "'=Sum,,clothing,,,,,,,item-2",
      '',
    ].join('\n'),
  });
});

it('renders the Facebook commerce pack with availability and title fallback', () => {
  expect(renderInventoryCsv([FULL, BARE], 'fb_commerce')).toEqual({
    filename: 'resale-fb_commerce.csv',
    rowCount: 2,
    csv: [
      'id,title,description,availability,condition,price,link,image_link,brand',
      'SKU-1,Denim jacket,"Blue, size M",in stock,used,50.00 USD,,,Unbranded',
      "item-2,'=Sum,'=Sum,out of stock,used,0.00 USD,,,Unbranded",
      '',
    ].join('\n'),
  });
});

it.each([
  ['poshmark', 80],
  ['fb_commerce', 99],
] as const)('cuts a %s title at %i characters', (format, limit) => {
  const long = { ...FULL, title: 'x'.repeat(120) };
  const { csv } = renderInventoryCsv([long], format);
  expect(csv).toContain(`,${'x'.repeat(limit)},`.slice(format === 'poshmark' ? 1 : 0));
  expect(csv).not.toContain('x'.repeat(limit + 1));
});

it('writes only the header for no items', () => {
  expect(renderInventoryCsv([], 'generic').rowCount).toBe(0);
  expect(renderInventoryCsv([], 'generic').csv.split('\n')).toHaveLength(2);
});

it('turns missing cells into empty text and leaves inner symbols alone', () => {
  expect(neutralizeCsvCell(null)).toBe('');
  expect(neutralizeCsvCell(undefined)).toBe('');
  expect(neutralizeCsvCell(0)).toBe('0');
  expect(neutralizeCsvCell(-5)).toBe("'-5");
  expect(neutralizeCsvCell('a=b')).toBe('a=b');
});
