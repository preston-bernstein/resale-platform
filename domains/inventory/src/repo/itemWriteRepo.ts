import { type DbClient, requireFirstRow } from '#generic/db.js';
import type { ItemCategory, ItemStatus } from '#product/coreTypes.js';
import { queryRow, queryRows } from '#product/dbRows.js';
import {
  type InventoryItemRow,
  type ItemPhotoRow,
  inventoryItemRow,
  itemPhotoRow,
} from './itemQueryRepo.js';

const INSERT_ITEM_SQL = `
  INSERT INTO inventory.items (
    title, category, description, internal_sku, location_id,
    acquisition_cost_cents, listing_price_cents, floor_price_cents,
    auto_accept_price_cents, status
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
  RETURNING id, internal_sku, category, title, description, status, location_id,
            acquisition_cost_cents, listing_price_cents, floor_price_cents,
            auto_accept_price_cents, sale_price_cents, sale_platform,
            sale_date::text AS sale_date, updated_at::text AS updated_at`;

const UPDATE_ITEM_SQL = `
  UPDATE inventory.items
  SET title = COALESCE($2, title),
      description = CASE WHEN $3 THEN $4 ELSE description END,
      status = COALESCE($5, status),
      location_id = CASE WHEN $6 THEN $7 ELSE location_id END,
      listing_price_cents = CASE WHEN $8 THEN $9 ELSE listing_price_cents END,
      floor_price_cents = CASE WHEN $10 THEN $11 ELSE floor_price_cents END,
      auto_accept_price_cents = CASE WHEN $12 THEN $13 ELSE auto_accept_price_cents END
  WHERE id = $1
  RETURNING id, internal_sku, category, title, description, status, location_id,
            acquisition_cost_cents, listing_price_cents, floor_price_cents,
            auto_accept_price_cents, sale_price_cents, sale_platform,
            sale_date::text AS sale_date, updated_at::text AS updated_at`;

const INSERT_PHOTO_SQL = `
  INSERT INTO inventory.item_photos (
    id, item_id, storage_key, mime_type, width_px, height_px, size_bytes, sort_order, alt_tag
  )
  VALUES (
    $1, $2, $3, $4, $5, $6, $7,
    COALESCE((SELECT MAX(sort_order) + 1 FROM inventory.item_photos WHERE item_id = $2), 0),
    $8
  )
  RETURNING id, item_id, storage_key, mime_type, width_px, height_px, size_bytes, sort_order, alt_tag`;

export interface InsertItemInput {
  title: string;
  category: ItemCategory;
  description?: string | null | undefined;
  internalSku?: string | null | undefined;
  locationId?: string | null | undefined;
  acquisitionCostCents?: number | undefined;
  listingPriceCents?: number | null | undefined;
  floorPriceCents?: number | null | undefined;
  autoAcceptPriceCents?: number | null | undefined;
  status?: ItemStatus | undefined;
}

export interface UpdateItemPatch {
  title?: string | undefined;
  description?: string | null | undefined;
  status?: ItemStatus | undefined;
  locationId?: string | null | undefined;
  listingPriceCents?: number | null | undefined;
  floorPriceCents?: number | null | undefined;
  autoAcceptPriceCents?: number | null | undefined;
}

export async function insertItemRow(
  tx: DbClient,
  input: InsertItemInput,
): Promise<InventoryItemRow> {
  const res = await queryRows(tx, inventoryItemRow, INSERT_ITEM_SQL, [
    input.title.trim(),
    input.category,
    input.description ?? null,
    input.internalSku ?? null,
    input.locationId ?? null,
    input.acquisitionCostCents ?? 0,
    input.listingPriceCents ?? null,
    input.floorPriceCents ?? null,
    input.autoAcceptPriceCents ?? null,
    input.status ?? 'Unlisted',
  ]);
  return requireFirstRow(res, 'insertItemRow');
}

export async function updateItemRow(
  tx: DbClient,
  itemId: string,
  patch: UpdateItemPatch,
): Promise<InventoryItemRow | null> {
  return queryRow(tx, inventoryItemRow, UPDATE_ITEM_SQL, [
    itemId,
    patch.title?.trim() ?? null,
    patch.description !== undefined,
    patch.description ?? null,
    patch.status ?? null,
    patch.locationId !== undefined,
    patch.locationId ?? null,
    patch.listingPriceCents !== undefined,
    patch.listingPriceCents ?? null,
    patch.floorPriceCents !== undefined,
    patch.floorPriceCents ?? null,
    patch.autoAcceptPriceCents !== undefined,
    patch.autoAcceptPriceCents ?? null,
  ]);
}

export async function insertItemPhotoRow(
  tx: DbClient,
  input: {
    id: string;
    itemId: string;
    storageKey: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    widthPx?: number | null;
    heightPx?: number | null;
    sizeBytes: number;
    altTag?: string | null | undefined;
  },
): Promise<ItemPhotoRow> {
  const res = await queryRows(tx, itemPhotoRow, INSERT_PHOTO_SQL, [
    input.id,
    input.itemId,
    input.storageKey,
    input.mimeType,
    input.widthPx ?? null,
    input.heightPx ?? null,
    input.sizeBytes,
    input.altTag ?? null,
  ]);
  return requireFirstRow(res, 'insertItemPhotoRow');
}
