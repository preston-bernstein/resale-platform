import type { DbClient } from '#generic/db.js';
import { NotFoundError } from '#generic/errors.js';
import { editImage, type ImageEdit } from '#generic/images/imageEdits.js';
import { findItemPhotoById, type ItemPhotoRow } from '../repo/itemQueryRepo.js';
import { deleteItemPhotoRow, updateItemPhotoRow } from '../repo/photoWriteRepo.js';
import type { MediaStoragePort } from './media.js';

export type { CropInsets, ImageEdit } from '#generic/images/imageEdits.js';

/** Where the untouched copy of an edited photo is kept. */
export function originalKey(storageKey: string): string {
  return storageKey.replace(/\.(\w+)$/, '.orig.$1');
}

async function requirePhoto(tx: DbClient, photoId: string): Promise<ItemPhotoRow> {
  const row = await findItemPhotoById(tx, photoId);
  if (!row) throw new NotFoundError('Photo', photoId, 'PHOTO_NOT_FOUND');
  return row;
}

async function readOriginal(storage: MediaStoragePort, row: ItemPhotoRow): Promise<Buffer> {
  const saved = await storage.get(originalKey(row.storage_key));
  if (saved) return saved;
  const current = await storage.get(row.storage_key);
  if (!current) throw new NotFoundError('Photo', row.id, 'PHOTO_OBJECT_MISSING');
  await storage.put(originalKey(row.storage_key), current, row.mime_type);
  return current;
}

/**
 * Rewrites a photo from its untouched original, so edits never stack and an empty edit restores it.
 */
export async function editItemPhoto(
  tx: DbClient,
  storage: MediaStoragePort,
  photoId: string,
  edit: ImageEdit,
): Promise<ItemPhotoRow> {
  const row = await requirePhoto(tx, photoId);
  const next = await editImage(await readOriginal(storage, row), edit);
  const stored = await storage.put(row.storage_key, next.data, row.mime_type);
  return updateItemPhotoRow(tx, photoId, {
    widthPx: next.width,
    heightPx: next.height,
    sizeBytes: stored.sizeBytes,
  });
}

/**
 * Deletes the photo row and returns the storage keys to remove once the transaction has committed.
 */
export async function deleteItemPhoto(tx: DbClient, photoId: string): Promise<string[]> {
  const row = await requirePhoto(tx, photoId);
  await deleteItemPhotoRow(tx, photoId);
  return [row.storage_key, originalKey(row.storage_key)];
}
