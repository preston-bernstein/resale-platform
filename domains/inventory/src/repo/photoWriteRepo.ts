import type { DbClient } from '#generic/db.js';
import { NotFoundError } from '#generic/errors.js';
import { queryRow } from '#product/dbRows.js';
import { type ItemPhotoRow, itemPhotoRow } from './itemQueryRepo.js';

export async function updateItemPhotoRow(
  tx: DbClient,
  photoId: string,
  next: { widthPx: number; heightPx: number; sizeBytes: number },
): Promise<ItemPhotoRow> {
  const row = await queryRow(
    tx,
    itemPhotoRow,
    `UPDATE inventory.item_photos SET width_px = $2, height_px = $3, size_bytes = $4
     WHERE id = $1
     RETURNING id, item_id, storage_key, mime_type, width_px, height_px, size_bytes, sort_order, alt_tag`,
    [photoId, next.widthPx, next.heightPx, next.sizeBytes],
  );
  if (!row) throw new NotFoundError('Photo', photoId, 'PHOTO_NOT_FOUND');
  return row;
}

export async function deleteItemPhotoRow(tx: DbClient, photoId: string): Promise<void> {
  await tx.query('DELETE FROM inventory.item_photos WHERE id = $1', [photoId]);
}
