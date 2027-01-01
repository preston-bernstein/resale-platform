import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';

export type SupportedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ImageStoragePort {
  put(
    storageKey: string,
    data: Buffer,
    mimeType: SupportedImageMime,
  ): Promise<{ sizeBytes: number }>;
  get(storageKey: string): Promise<Buffer | null>;
  delete(storageKey: string): Promise<void>;
}

export const IMAGE_MIME_TO_EXT: Readonly<Record<SupportedImageMime, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const SUPPORTED_MIMES = new Set<SupportedImageMime>(['image/jpeg', 'image/png', 'image/webp']);
const JPEG_WEBP_QUALITY = 90;
const MAX_IMAGE_PIXELS = 25_000_000;
const MASTER_MAX_EDGE_PX = 1600;
const MASTER_JPEG_QUALITY = 82;
/** 20 MiB raw input cap preventing image decompression bombs before Sharp decodes pixels. */
export const MAX_IMAGE_INPUT_BYTES = 20_971_520;

export function assertSafeStorageKey(storageKey: string): string {
  const trimmed = storageKey.trim();
  if (
    !trimmed ||
    trimmed.includes('\0') ||
    trimmed.includes('\\') ||
    path.isAbsolute(trimmed) ||
    trimmed.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')
  ) {
    throw new Error(`Unsafe storage key: ${storageKey}`);
  }
  return trimmed;
}

export function inferImageMimeFromPath(filePath: string): SupportedImageMime {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

/**
 * Inspects true binary magic bytes via `file-type` (MIT) instead of trusting file extensions.
 */
export async function detectSupportedImageMime(buf: Buffer): Promise<SupportedImageMime | null> {
  const detected = await fileTypeFromBuffer(buf);
  return detected && SUPPORTED_MIMES.has(detected.mime as SupportedImageMime)
    ? (detected.mime as SupportedImageMime)
    : null;
}

/** Validates size and magic bytes, then opens an auto-oriented decoder with pixel caps. */
async function openImage(buf: Buffer) {
  if (buf.length === 0) {
    throw new Error('Image payload must not be empty');
  }
  if (buf.length > MAX_IMAGE_INPUT_BYTES) {
    throw new Error(`Image payload exceeds ${MAX_IMAGE_INPUT_BYTES} byte limit`);
  }
  if (!(await detectSupportedImageMime(buf))) {
    throw new Error('Unsupported or unrecognized image binary payload');
  }
  return sharp(buf, {
    failOn: 'error',
    limitInputPixels: MAX_IMAGE_PIXELS,
    sequentialRead: true,
  }).rotate();
}

/**
 * Server-side metadata stripper powered by Sharp (libvips) + `file-type`.
 * Enforces byte & pixel caps, validates magic bytes & real pixel decoding, auto-orients,
 * and strips EXIF/GPS/XMP/ICC/IPTC.
 */
export async function stripImageMetadata(
  buf: Buffer,
  mimeType: SupportedImageMime,
): Promise<Buffer> {
  const pipeline = await openImage(buf);
  switch (mimeType) {
    case 'image/jpeg':
      return pipeline.jpeg({ quality: JPEG_WEBP_QUALITY }).toBuffer();
    case 'image/png':
      return pipeline.png().toBuffer();
    case 'image/webp':
      return pipeline.webp({ quality: JPEG_WEBP_QUALITY }).toBuffer();
  }
}

export interface MasterPhoto {
  data: Buffer;
  width: number;
  height: number;
}

/**
 * Builds the stored master photo: upright, metadata-free JPEG with the longest edge capped at 1600px.
 */
export async function normalizeMasterPhoto(buf: Buffer): Promise<MasterPhoto> {
  const image = await openImage(buf);
  const { data, info } = await image
    .resize({
      width: MASTER_MAX_EDGE_PX,
      height: MASTER_MAX_EDGE_PX,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: MASTER_JPEG_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
