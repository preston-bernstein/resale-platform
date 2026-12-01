import { open, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import pLimit from 'p-limit';
import { assertUuid, type DbClient } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { MAX_IMAGE_INPUT_BYTES } from '#generic/imageStorage.js';
import {
  buildStorageKey,
  inferImageMimeFromPath,
  type LocalFilesystemMediaStorage,
} from '../services/media.js';

const LEGACY_PHOTO_CONCURRENCY = 4;

interface LegacyPhotoRow {
  id: string;
  item_id: string;
  tenant_id: string;
  path: string;
  sort_order: number;
  created_at: string;
}

async function readSafeLegacyPhoto(rootDir: string, relativePhotoPath: string): Promise<Buffer> {
  if (
    !relativePhotoPath ||
    relativePhotoPath.includes('\0') ||
    path.isAbsolute(relativePhotoPath) ||
    relativePhotoPath.split(/[/\\]/).includes('..')
  ) {
    throw new ValidationError(`Unsafe legacy photo path: ${relativePhotoPath}`);
  }
  const realRoot = await realpath(rootDir);
  const candidate = path.resolve(realRoot, relativePhotoPath);
  const realTarget = await realpath(candidate);
  const rel = path.relative(realRoot, realTarget);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new ValidationError(`Legacy photo path escapes source directory: ${relativePhotoPath}`);
  }
  const handle = await open(realTarget, 'r');
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size > MAX_IMAGE_INPUT_BYTES) {
      throw new ValidationError(
        `Legacy photo exceeds allowed file constraints: ${relativePhotoPath}`,
      );
    }
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

async function prepareLegacyPhotos(
  rows: readonly LegacyPhotoRow[],
  mediaStorage: LocalFilesystemMediaStorage | null,
  legacyPhotosDir?: string,
) {
  const limit = pLimit(LEGACY_PHOTO_CONCURRENCY);
  return Promise.all(
    rows.map((p) =>
      limit(async () => {
        const mimeType = inferImageMimeFromPath(p.path);
        const storageKey = buildStorageKey(p.tenant_id, p.item_id, p.id, mimeType);
        let sizeBytes: number | null = null;
        if (mediaStorage && legacyPhotosDir) {
          const rawPhoto = await readSafeLegacyPhoto(legacyPhotosDir, p.path);
          sizeBytes = (await mediaStorage.put(storageKey, rawPhoto, mimeType)).sizeBytes;
        }
        return { p, mimeType, storageKey, sizeBytes };
      }),
    ),
  );
}

/**
 * Copies & EXIF-strips legacy SQLite `item_photos` into canonical media storage + PostgreSQL.
 */
export async function migrateLegacyPhotos(params: {
  sqlite: DatabaseSync;
  tx: DbClient;
  defaultTenantId: string;
  mediaStorage: LocalFilesystemMediaStorage | null;
  legacyPhotosDir?: string;
}): Promise<number> {
  const { sqlite, tx, mediaStorage, legacyPhotosDir } = params;
  const safeTenantId = assertUuid(params.defaultTenantId, 'defaultTenantId');
  const exists = sqlite
    .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='item_photos'`)
    .get();
  if (exists == null) return 0;

  const rows = sqlite
    .prepare(
      `SELECT p.id, p.item_id, COALESCE(i.tenant_id, ?) AS tenant_id, p.path, p.sort_order, p.created_at
       FROM item_photos p JOIN items i ON i.id = p.item_id`,
    )
    .all(safeTenantId) as unknown as LegacyPhotoRow[];

  const prepared = await prepareLegacyPhotos(rows, mediaStorage, legacyPhotosDir);
  let migrated = 0;
  for (const { p, mimeType, storageKey, sizeBytes } of prepared) {
    const res = await tx.query(
      `INSERT INTO inventory.item_photos (id, tenant_id, item_id, storage_key, mime_type, size_bytes, sort_order, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
      [p.id, p.tenant_id, p.item_id, storageKey, mimeType, sizeBytes, p.sort_order, p.created_at],
    );
    if ((res.rowCount ?? 0) > 0) migrated++;
  }
  return migrated;
}
