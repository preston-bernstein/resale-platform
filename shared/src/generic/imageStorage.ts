import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  assertSafeStorageKey,
  type SupportedImageMime,
  stripImageMetadata,
} from './imageSanitizer.js';

export {
  assertSafeStorageKey,
  detectSupportedImageMime,
  IMAGE_MIME_TO_EXT,
  inferImageMimeFromPath,
  MAX_IMAGE_INPUT_BYTES,
  type SupportedImageMime,
  stripImageMetadata,
} from './imageSanitizer.js';

export interface ImageStoragePort {
  put(
    storageKey: string,
    data: Buffer,
    mimeType: SupportedImageMime,
  ): Promise<{ sizeBytes: number }>;
  delete(storageKey: string): Promise<void>;
}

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

  async delete(storageKey: string): Promise<void> {
    try {
      await unlink(this.resolveSafePath(storageKey));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
}

/**
 * S3-compatible image storage (MinIO, Garage, R2, AWS S3) enforcing EXIF/GPS stripping on write.
 */
export class S3ImageStorage implements ImageStoragePort {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(options: {
    bucket: string;
    region?: string;
    endpoint?: string;
    credentials?: { accessKeyId: string; secretAccessKey: string };
    forcePathStyle?: boolean;
    client?: S3Client;
  }) {
    this.bucket = options.bucket;
    this.client =
      options.client ??
      new S3Client({
        region: options.region ?? 'us-east-1',
        endpoint: options.endpoint,
        credentials: options.credentials,
        forcePathStyle: options.forcePathStyle ?? Boolean(options.endpoint),
      });
  }

  async put(
    storageKey: string,
    data: Buffer,
    mimeType: SupportedImageMime,
  ): Promise<{ sizeBytes: number }> {
    const safeKey = assertSafeStorageKey(storageKey);
    const cleaned = await stripImageMetadata(data, mimeType);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
        Body: cleaned,
        ContentType: mimeType,
      }),
    );
    return { sizeBytes: cleaned.length };
  }

  async delete(storageKey: string): Promise<void> {
    const safeKey = assertSafeStorageKey(storageKey);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: safeKey }));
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

  async delete(storageKey: string): Promise<void> {
    this.objects.delete(assertSafeStorageKey(storageKey));
  }
}
