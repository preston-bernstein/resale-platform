import { assertUuid } from '#generic/db.js';
import {
  IMAGE_MIME_TO_EXT,
  type ImageStoragePort,
  InMemoryImageStorage,
  LocalFilesystemImageStorage,
  S3ImageStorage,
  type SupportedImageMime,
} from '#generic/images/imageStorage.js';

export {
  detectSupportedImageMime,
  inferImageMimeFromPath,
  normalizeMasterPhoto,
  stripImageMetadata,
} from '#generic/images/imageStorage.js';

export type MediaStoragePort = ImageStoragePort;
export {
  InMemoryImageStorage as InMemoryMediaStorage,
  LocalFilesystemImageStorage as LocalFilesystemMediaStorage,
  S3ImageStorage as S3MediaStorage,
};

/**
 * Canonical tenant-partitioned inventory photo key (`<tenantId>/<itemId>/<photoId>.<ext>`).
 */
export function buildStorageKey(
  tenantId: string,
  itemId: string,
  photoId: string,
  mimeType: SupportedImageMime,
): string {
  return `${assertUuid(tenantId, 'tenantId')}/${assertUuid(itemId, 'itemId')}/${assertUuid(photoId, 'photoId')}.${IMAGE_MIME_TO_EXT[mimeType]}`;
}
