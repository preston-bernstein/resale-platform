import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import type { ItemStatus } from '#product/coreTypes.js';
import { itemPriceColumns, itemTextColumns, queryRows } from '#product/dbRows.js';
import type { ExportableInventoryItem } from '../core/csvExport.js';

const activeItemMatchRow = z.object({
  id: z.string(),
  title: z.string(),
  internal_sku: z.string().nullable(),
  listing_price_cents: z.number().int().nullable(),
  external_urls: z.array(z.string()),
}) satisfies z.ZodType<ActiveItemMatchRow>;
export interface ActiveItemMatchRow {
  id: string;
  title: string;
  internal_sku: string | null;
  listing_price_cents: number | null;
  external_urls: string[];
}

const exportableItemRow: z.ZodType<ExportableInventoryItem> = z.object({
  ...itemTextColumns,
  ...itemPriceColumns,
  location_code: z.string().nullable(),
  photo_count: z.number().int(),
});

export async function queryExportableInventoryItems(
  tx: DbClient,
  statusFilter: ItemStatus | 'all',
): Promise<ExportableInventoryItem[]> {
  return queryRows(
    tx,
    exportableItemRow,
    `SELECT i.id, i.internal_sku, i.category, i.title, i.description, i.status,
            i.acquisition_cost_cents, i.listing_price_cents, i.floor_price_cents,
            l.code AS location_code,
            (SELECT count(*)::int FROM inventory.item_photos p WHERE p.item_id = i.id) AS photo_count
     FROM inventory.items i
     LEFT JOIN inventory.locations l ON l.id = i.location_id
     WHERE ($1::text = 'all' OR i.status = $1)
     ORDER BY i.updated_at DESC`,
    [statusFilter],
  );
}

export async function queryActiveItemsForEmailMatch(tx: DbClient): Promise<ActiveItemMatchRow[]> {
  return queryRows(
    tx,
    activeItemMatchRow,
    `SELECT i.id, i.title, i.internal_sku, i.listing_price_cents,
            COALESCE(
              array_agg(cl.external_url) FILTER (WHERE cl.external_url IS NOT NULL),
              ARRAY[]::text[]
            ) AS external_urls
     FROM inventory.items i
     LEFT JOIN listings.channel_listings cl ON cl.item_id = i.id
     WHERE i.status IN ('Listed', 'Sale Pending')
     GROUP BY i.id, i.title, i.internal_sku, i.listing_price_cents`,
  );
}
