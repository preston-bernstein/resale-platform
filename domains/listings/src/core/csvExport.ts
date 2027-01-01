import { stringify } from 'csv-stringify/sync';
import { centsToDollarsNumber, computeNetParityGrossCents } from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ItemCategory, ItemStatus } from '#product/coreTypes.js';
import { truncateOnWordBoundary } from './translator.js';

export type CsvExportFormat = 'generic' | 'poshmark' | 'fb_commerce';

export interface ExportableInventoryItem {
  id: string;
  internal_sku: string | null;
  category: ItemCategory;
  title: string;
  description: string | null;
  status: ItemStatus;
  acquisition_cost_cents: number;
  listing_price_cents: number | null;
  floor_price_cents: number | null;
  location_code: string | null;
  photo_count: number;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const USD_DECIMALS = 2;

export function neutralizeCsvCell(value: string | number | null | undefined): string {
  if (isNullish(value)) return '';
  const text = String(value);
  return FORMULA_PREFIX_RE.test(text) ? `'${text}` : text;
}

function formatUsd(cents: number | null): string {
  if (isNullish(cents)) return '';
  return centsToDollarsNumber(cents).toFixed(USD_DECIMALS);
}

function buildGenericRows(items: readonly ExportableInventoryItem[]) {
  const columns = [
    'sku',
    'title',
    'description',
    'category',
    'status',
    'price_usd',
    'floor_usd',
    'cost_usd',
    'bin_location',
    'photo_count',
  ];
  const rows = items.map((item) => [
    neutralizeCsvCell(item.internal_sku ?? item.id),
    neutralizeCsvCell(item.title),
    neutralizeCsvCell(item.description),
    neutralizeCsvCell(item.category),
    neutralizeCsvCell(item.status),
    formatUsd(item.listing_price_cents),
    formatUsd(item.floor_price_cents),
    formatUsd(item.acquisition_cost_cents),
    neutralizeCsvCell(item.location_code),
    String(item.photo_count),
  ]);
  return { columns, rows };
}

function poshmarkPrice(
  listingCents: ExportableInventoryItem['listing_price_cents'],
  fee: Parameters<typeof computeNetParityGrossCents>[1],
): string {
  if (isNullish(listingCents)) return '';
  const grossCents = computeNetParityGrossCents(listingCents, fee);
  return String(Math.round(centsToDollarsNumber(grossCents)));
}

function buildPoshmarkRows(items: readonly ExportableInventoryItem[]) {
  const catalog = CHANNEL_CATALOG.poshmark;
  const columns = [
    'Title',
    'Description',
    'Category',
    'Subcategory',
    'Size',
    'Brand',
    'Color',
    'Listing Price',
    'Original Price',
    'SKU',
  ];
  const rows = items.map((item) => {
    const price = poshmarkPrice(item.listing_price_cents, catalog.defaultFee);
    return [
      neutralizeCsvCell(truncateOnWordBoundary(item.title, catalog.titleLimit)),
      neutralizeCsvCell(item.description),
      neutralizeCsvCell(item.category),
      '',
      '',
      '',
      '',
      price,
      price,
      neutralizeCsvCell(item.internal_sku ?? item.id),
    ];
  });
  return { columns, rows };
}

function buildFbCommerceRows(items: readonly ExportableInventoryItem[]) {
  const catalog = CHANNEL_CATALOG.fb_marketplace;
  const columns = [
    'id',
    'title',
    'description',
    'availability',
    'condition',
    'price',
    'link',
    'image_link',
    'brand',
  ];
  const rows = items.map((item) => [
    neutralizeCsvCell(item.internal_sku ?? item.id),
    neutralizeCsvCell(truncateOnWordBoundary(item.title, catalog.titleLimit)),
    neutralizeCsvCell(item.description ?? item.title),
    item.status === 'Sold' ? 'out of stock' : 'in stock',
    'used',
    !isNullish(item.listing_price_cents)
      ? `${formatUsd(item.listing_price_cents)} USD`
      : '0.00 USD',
    '',
    '',
    'Unbranded',
  ]);
  return { columns, rows };
}

/**
 * Renders tenant inventory into a sanitized CSV pack with OWASP formula neutralization.
 */
export function renderInventoryCsv(
  items: readonly ExportableInventoryItem[],
  format: CsvExportFormat,
): { filename: string; csv: string; rowCount: number } {
  const builders = {
    generic: buildGenericRows,
    poshmark: buildPoshmarkRows,
    fb_commerce: buildFbCommerceRows,
  };
  const { columns, rows } = builders[format](items);
  const csv = stringify([columns, ...rows]);
  return { filename: `resale-${format}.csv`, csv, rowCount: rows.length };
}
