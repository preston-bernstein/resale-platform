import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  assertSafeStorageKey,
  type ImageStoragePort,
  type SupportedImageMime,
  stripImageMetadata,
} from './imageSanitizer.js';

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
        ...(options.endpoint === undefined ? {} : { endpoint: options.endpoint }),
        ...(options.credentials === undefined ? {} : { credentials: options.credentials }),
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

  async get(storageKey: string): Promise<Buffer | null> {
    const safeKey = assertSafeStorageKey(storageKey);
    try {
      const res = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: safeKey }),
      );
      if (!res.Body) return null;
      return Buffer.from(await res.Body.transformToByteArray());
    } catch (err) {
      if ((err as { name?: string }).name === 'NoSuchKey') return null;
      throw err;
    }
  }

  async delete(storageKey: string): Promise<void> {
    const safeKey = assertSafeStorageKey(storageKey);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: safeKey }));
  }
}
