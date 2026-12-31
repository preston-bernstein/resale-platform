import type { DbClient } from '#generic/db.js';
import type { ItemCategory, ItemStatus } from '#product/coreTypes.js';

const DEFAULT_ITEM_LIMIT = 50;

export interface InventoryItemRow {
  id: string;
  internal_sku: string | null;
  category: ItemCategory;
  title: string;
  description: string | null;
  status: ItemStatus;
  location_id: string | null;
  acquisition_cost_cents: number;
  listing_price_cents: number | null;
  floor_price_cents: number | null;
  auto_accept_price_cents: number | null;
  sale_price_cents: number | null;
  sale_platform: string | null;
  sale_date: string | null;
  updated_at: string;
  primary_photo_id?: string | null;
}

export interface ItemPhotoRow {
  id: string;
  item_id: string;
  storage_key: string;
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
  width_px: number | null;
  height_px: number | null;
  size_bytes: number | null;
  sort_order: number;
  alt_tag: string | null;
}

export interface LocationRow {
  id: string;
  code: string;
  label: string;
  notes: string | null;
}

export async function listItemRows(
  tx: DbClient,
  filter?: {
    status?: ItemStatus | undefined;
    category?: ItemCategory | undefined;
    search?: string | undefined;
    limit?: number;
  },
): Promise<InventoryItemRow[]> {
  const limit = filter?.limit ?? DEFAULT_ITEM_LIMIT;
  const searchPattern = filter?.search?.trim() ? `%${filter.search.trim()}%` : null;
  const res = await tx.query<InventoryItemRow>(
    `SELECT i.id, i.internal_sku, i.category, i.title, i.description, i.status, i.location_id,
            i.acquisition_cost_cents, i.listing_price_cents, i.floor_price_cents,
            i.auto_accept_price_cents, i.sale_price_cents, i.sale_platform,
            i.sale_date::text AS sale_date, i.updated_at::text AS updated_at,
            (SELECT p.id FROM inventory.item_photos p
             WHERE p.item_id = i.id ORDER BY p.sort_order ASC, p.created_at ASC LIMIT 1) AS primary_photo_id
     FROM inventory.items i
     WHERE ($1::text IS NULL OR i.status = $1)
       AND ($2::text IS NULL OR i.category = $2)
       AND ($3::text IS NULL OR i.title ILIKE $3 OR COALESCE(i.internal_sku, '') ILIKE $3)
     ORDER BY i.updated_at DESC
     LIMIT $4`,
    [filter?.status ?? null, filter?.category ?? null, searchPattern, limit],
  );
  return res.rows;
}

export async function findItemRowById(
  tx: DbClient,
  itemId: string,
): Promise<InventoryItemRow | null> {
  const res = await tx.query<InventoryItemRow>(
    `SELECT id, internal_sku, category, title, description, status, location_id,
            acquisition_cost_cents, listing_price_cents, floor_price_cents,
            auto_accept_price_cents, sale_price_cents, sale_platform,
            sale_date::text AS sale_date, updated_at::text AS updated_at
     FROM inventory.items WHERE id = $1`,
    [itemId],
  );
  return res.rows[0] ?? null;
}

export async function listItemPhotoRows(tx: DbClient, itemId: string): Promise<ItemPhotoRow[]> {
  const res = await tx.query<ItemPhotoRow>(
    `SELECT id, item_id, storage_key, mime_type, width_px, height_px, size_bytes, sort_order, alt_tag
     FROM inventory.item_photos
     WHERE item_id = $1
     ORDER BY sort_order ASC, created_at ASC`,
    [itemId],
  );
  return res.rows;
}

export async function findItemPhotoById(
  tx: DbClient,
  photoId: string,
): Promise<ItemPhotoRow | null> {
  const res = await tx.query<ItemPhotoRow>(
    `SELECT id, item_id, storage_key, mime_type, width_px, height_px, size_bytes, sort_order, alt_tag
     FROM inventory.item_photos WHERE id = $1`,
    [photoId],
  );
  return res.rows[0] ?? null;
}

export async function listLocationRows(tx: DbClient): Promise<LocationRow[]> {
  const res = await tx.query<LocationRow>(
    `SELECT id, code::text AS code, label, notes FROM inventory.locations ORDER BY code ASC`,
  );
  return res.rows;
}
