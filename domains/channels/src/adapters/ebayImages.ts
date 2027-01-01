import type { ImageStoragePort } from '#generic/images/imageStorage.js';
import { ConnectorPlatformError } from '../types.js';
import type { ChannelHttpClient } from './httpClient.js';

const EBAY_MAX_PHOTOS = 24;
const UPLOAD_PATH = '/commerce/media/v1_beta/image/create_image_from_file';

export type PhotoReader = Pick<ImageStoragePort, 'get'>;

async function readPhoto(photos: PhotoReader, key: string): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await photos.get(key);
  if (!bytes) {
    throw new ConnectorPlatformError('ebay', 'PHOTO_MISSING', `Stored photo not found: ${key}`);
  }
  return new Uint8Array(bytes);
}

async function uploadPhoto(
  media: ChannelHttpClient,
  token: string,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const form = new FormData();
  form.set('image', new Blob([bytes], { type: 'image/jpeg' }), 'photo.jpg');
  // WHY: encoding the form first yields the boundary header, which replaces the client's JSON type.
  const encoded = new Response(form);
  const res = await media.request(token, UPLOAD_PATH, {
    method: 'POST',
    headers: { 'Content-Type': encoded.headers.get('content-type') ?? '' },
    body: await encoded.arrayBuffer(),
  });
  const { imageUrl } = (await res.json()) as { imageUrl?: unknown };
  if (typeof imageUrl !== 'string') {
    throw new ConnectorPlatformError('ebay', 'MISSING_IMAGE_URL', 'eBay reply has no imageUrl');
  }
  return imageUrl;
}

/**
 * Sends stored photos to eBay Picture Services and returns their URLs in the same order. Every photo
 * is read before the first upload, so a missing file stops the listing before eBay sees anything.
 */
export async function uploadEbayPhotos(
  media: ChannelHttpClient,
  token: string,
  source: { photos: PhotoReader; keys: readonly string[] },
): Promise<string[]> {
  const keys = source.keys.slice(0, EBAY_MAX_PHOTOS);
  const files = await Promise.all(keys.map((key) => readPhoto(source.photos, key)));
  const urls: string[] = [];
  for (const bytes of files) urls.push(await uploadPhoto(media, token, bytes));
  return urls;
}
