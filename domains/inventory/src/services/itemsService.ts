import crypto from 'node:crypto';
import type { DbClient } from '#generic/db.js';
import { NotFoundError, ValidationError } from '#generic/errors.js';
import type { ItemCategory, ItemStatus } from '#product/coreTypes.js';
import {
  findItemPhotoById,
  findItemRowById,
  type InventoryItemRow,
  type ItemPhotoRow,
  type LocationRow,
  listItemPhotoRows,
  listItemRows,
  listLocationRows,
} from '../repo/itemQueryRepo.js';
import { lockItemExists } from '../repo/itemRepo.js';
import {
  type InsertItemInput,
  insertItemPhotoRow,
  insertItemRow,
  type UpdateItemPatch,
  updateItemRow,
} from '../repo/itemWriteRepo.js';
import {
  type OutboxEventRow,
  readOutboxEventsAfterCursor,
  upsertOutboxCursor,
} from '../repo/outboxRepo.js';
import {
  buildStorageKey,
  detectSupportedImageMime,
  type MediaStoragePort,
  normalizeMasterPhoto,
} from './media.js';

export type {
  InsertItemInput,
  InventoryItemRow,
  ItemPhotoRow,
  LocationRow,
  OutboxEventRow,
  UpdateItemPatch,
};

const BYTES_PER_KIB = 1024;
const MAX_PHOTO_MIB = 8;
const MAX_PHOTO_BYTES = MAX_PHOTO_MIB * BYTES_PER_KIB * BYTES_PER_KIB;
const DEFAULT_LIST_LIMIT = 50;
const MAX_LIST_LIMIT = 100;
const DEFAULT_OUTBOX_BATCH = 20;

export function listInventoryItems(
  tx: DbClient,
  filter?: {
    status?: ItemStatus | undefined;
    category?: ItemCategory | undefined;
    search?: string | undefined;
    limit?: number | undefined;
  },
): Promise<InventoryItemRow[]> {
  const limit = Math.min(Math.max(filter?.limit ?? DEFAULT_LIST_LIMIT, 1), MAX_LIST_LIMIT);
  return listItemRows(tx, { ...filter, limit });
}

export async function getInventoryItemDetail(
  tx: DbClient,
  itemId: string,
): Promise<{ item: InventoryItemRow; photos: ItemPhotoRow[] }> {
  const item = await findItemRowById(tx, itemId);
  if (!item) throw new NotFoundError('Item', itemId);
  const photos = await listItemPhotoRows(tx, itemId);
  return { item, photos };
}

export async function createInventoryItem(
  tx: DbClient,
  input: Parameters<typeof insertItemRow>[1],
): Promise<InventoryItemRow> {
  if (!input.title.trim()) throw new ValidationError('title must be non-empty');
  return insertItemRow(tx, input);
}

export async function updateInventoryItem(
  tx: DbClient,
  itemId: string,
  patch: Parameters<typeof updateItemRow>[2],
): Promise<InventoryItemRow> {
  const updated = await updateItemRow(tx, itemId, patch);
  if (!updated) throw new NotFoundError('Item', itemId);
  return updated;
}

/**
 * Strips EXIF/GPS metadata server-side via Sharp, stores the sanitized image in `storage`,
 * and records metadata in `inventory.item_photos` under tenant RLS.
 */
export async function uploadItemPhoto(
  tx: DbClient,
  storage: MediaStoragePort,
  params: {
    tenantId: string;
    itemId: string;
    rawBytes: Buffer;
    altTag?: string | null | undefined;
  },
): Promise<ItemPhotoRow> {
  if (params.rawBytes.length === 0 || params.rawBytes.length > MAX_PHOTO_BYTES) {
    throw new ValidationError(`Photo size must be between 1 byte and ${MAX_PHOTO_BYTES} bytes`);
  }
  if (!(await lockItemExists(tx, params.itemId))) {
    throw new NotFoundError('Item', params.itemId);
  }
  if (!(await detectSupportedImageMime(params.rawBytes))) {
    throw new ValidationError('Unsupported image format (expected JPEG, PNG, or WebP)');
  }
  const master = await normalizeMasterPhoto(params.rawBytes);
  const mimeType = 'image/jpeg';
  const photoId = crypto.randomUUID();
  const storageKey = buildStorageKey(params.tenantId, params.itemId, photoId, mimeType);
  const stored = await storage.put(storageKey, master.data, mimeType);
  return insertItemPhotoRow(tx, {
    id: photoId,
    itemId: params.itemId,
    storageKey,
    mimeType,
    widthPx: master.width,
    heightPx: master.height,
    sizeBytes: stored.sizeBytes,
    altTag: params.altTag,
  });
}

export async function loadItemPhotoBytes(
  tx: DbClient,
  storage: MediaStoragePort,
  photoId: string,
): Promise<{ buffer: Buffer; mimeType: string }> {
  const row = await findItemPhotoById(tx, photoId);
  if (!row) throw new NotFoundError('Photo', photoId, 'PHOTO_NOT_FOUND');
  const buffer = await storage.get(row.storage_key);
  if (!buffer) throw new NotFoundError('Photo', photoId, 'PHOTO_OBJECT_MISSING');
  return { buffer, mimeType: row.mime_type };
}

export function listLocations(tx: DbClient): Promise<LocationRow[]> {
  return listLocationRows(tx);
}

export function readUnprocessedOutboxBatch(
  tx: DbClient,
  consumerName: string,
  limit = DEFAULT_OUTBOX_BATCH,
): Promise<OutboxEventRow[]> {
  return readOutboxEventsAfterCursor(tx, consumerName, limit);
}

export function advanceOutboxCursor(
  tx: DbClient,
  consumerName: string,
  lastEventId: number,
): Promise<void> {
  return upsertOutboxCursor(tx, consumerName, lastEventId);
}
