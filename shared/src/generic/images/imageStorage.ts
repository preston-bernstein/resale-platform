import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  assertSafeStorageKey,
  type ImageStoragePort,
  type SupportedImageMime,
  stripImageMetadata,
} from './imageSanitizer.js';

export {
  assertSafeStorageKey,
  detectSupportedImageMime,
  IMAGE_MIME_TO_EXT,
  type ImageStoragePort,
  inferImageMimeFromPath,
  MAX_IMAGE_INPUT_BYTES,
  type MasterPhoto,
  normalizeMasterPhoto,
  type SupportedImageMime,
  stripImageMetadata,
} from './imageSanitizer.js';
export { S3ImageStorage } from './s3ImageStorage.js';

/**
 * Path-traversal-safe local filesystem image storage enforcing EXIF/GPS stripping on write.
 */
export class LocalFilesystemImageStorage implements ImageStoragePort {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolveSafePath(storageKey: string): string {
    const safeKey = assertSafeStorageKey(storageKey);
    const target = path.resolve(this.rootDir, safeKey);
    const rel = path.relative(this.rootDir, target);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Storage key escapes root directory: ${storageKey}`);
    }
    return target;
  }

  async put(
    storageKey: string,
    data: Buffer,
    mimeType: SupportedImageMime,
  ): Promise<{ sizeBytes: number }> {
    const fullPath = this.resolveSafePath(storageKey);
    const cleaned = await stripImageMetadata(data, mimeType);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, cleaned);
    return { sizeBytes: cleaned.length };
  }

  async get(storageKey: string): Promise<Buffer | null> {
    try {
      return await readFile(this.resolveSafePath(storageKey));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
  }

  async delete(storageKey: string): Promise<void> {
    try {
      await unlink(this.resolveSafePath(storageKey));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
}

/**
 * In-memory `ImageStoragePort` enforcing the exact same Sharp EXIF/GPS stripping contract.
 */
export class InMemoryImageStorage implements ImageStoragePort {
  readonly objects = new Map<string, { data: Buffer; mimeType: SupportedImageMime }>();

  async put(
    storageKey: string,
    data: Buffer,
    mimeType: SupportedImageMime,
  ): Promise<{ sizeBytes: number }> {
    const safeKey = assertSafeStorageKey(storageKey);
    const cleaned = await stripImageMetadata(data, mimeType);
    this.objects.set(safeKey, { data: cleaned, mimeType });
    return { sizeBytes: cleaned.length };
  }

  // WHY: `then` turns a bad storage key into a rejection, as the port promises.
  get(storageKey: string): Promise<Buffer | null> {
    return Promise.resolve().then(
      () => this.objects.get(assertSafeStorageKey(storageKey))?.data ?? null,
    );
  }

  delete(storageKey: string): Promise<void> {
    return Promise.resolve().then(() => {
      this.objects.delete(assertSafeStorageKey(storageKey));
    });
  }
}
