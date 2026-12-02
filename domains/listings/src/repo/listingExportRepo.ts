import type { DbClient } from '#generic/db.js';
import type { ItemStatus } from '#product/coreTypes.js';
import type { ExportableInventoryItem } from '../core/csvExport.js';

export interface ActiveItemMatchRow {
  id: string;
  title: string;
  internal_sku: string | null;
  listing_price_cents: number | null;
  external_urls: string[];
}

export async function queryExportableInventoryItems(
  tx: DbClient,
  statusFilter: ItemStatus | 'all',
): Promise<ExportableInventoryItem[]> {
  const res = await tx.query<ExportableInventoryItem>(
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
  return res.rows;
}

export async function queryActiveItemsForEmailMatch(tx: DbClient): Promise<ActiveItemMatchRow[]> {
  const res = await tx.query<ActiveItemMatchRow>(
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
  return res.rows;
}
