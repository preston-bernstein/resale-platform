import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { InMemoryImageStorage } from '#generic/images/imageStorage.js';
import { createEbayAdapter } from '../src/adapters/ebay.js';

const EPS = 'https://i.ebayimg.com/images/g';

/** Answers like eBay: each image upload gets its own picture URL. */
function fakeEbay() {
  const calls: { url: string; type: string; body: string }[] = [];
  let images = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    const body = await request.text();
    calls.push({ url: request.url, type: request.headers.get('content-type') ?? '', body });
    if (request.url.includes('create_image_from_file')) {
      images += 1;
      return Response.json({ imageUrl: `${EPS}/${images}.jpg` }, { status: 201 });
    }
    return Response.json({ offerId: 'offer-1' });
  };
  return { calls, fetchImpl };
}

async function storageWith(keys: string[]) {
  const storage = new InMemoryImageStorage();
  const jpeg = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#111' } })
    .jpeg()
    .toBuffer();
  await Promise.all(keys.map((key) => storage.put(key, jpeg, 'image/jpeg')));
  return storage;
}

const payload = (photoKeys: string[]) => ({
  itemId: '11111111-2222-4333-8444-555555555555',
  title: 'Lamp',
  description: 'Works',
  conditionLabel: 'USED_GOOD',
  priceCents: 2500,
  photoKeys,
});

const inventoryBody = (calls: ReturnType<typeof fakeEbay>['calls']) =>
  JSON.parse(calls.find((c) => c.url.includes('/inventory_item/'))?.body ?? '{}') as {
    product: { imageUrls?: string[] };
  };

describe('eBay listing photos', () => {
  it('uploads each photo to eBay and lists the returned URLs in order', async () => {
    const { calls, fetchImpl } = fakeEbay();
    const photos = await storageWith(['a.jpg', 'b.jpg']);
    const adapter = createEbayAdapter({ fetchImpl, photos });
    await adapter.listingPort?.createListing('tok', payload(['a.jpg', 'b.jpg']), {
      draftOnly: true,
    });
    const uploads = calls.filter((c) => c.url.includes('create_image_from_file'));
    expect(uploads.map((c) => new URL(c.url).host)).toStrictEqual([
      'apim.sandbox.ebay.com',
      'apim.sandbox.ebay.com',
    ]);
    expect(uploads[0]?.type).toContain('multipart/form-data; boundary=');
    expect(uploads[0]?.body).toContain('name="image"');
    expect(inventoryBody(calls).product.imageUrls).toStrictEqual([`${EPS}/1.jpg`, `${EPS}/2.jpg`]);
  });

  it('refuses to list when a stored photo is missing, before creating anything', async () => {
    const { calls, fetchImpl } = fakeEbay();
    const adapter = createEbayAdapter({ fetchImpl, photos: await storageWith([]) });
    await expect(adapter.listingPort?.createListing('tok', payload(['gone.jpg']))).rejects.toThrow(
      /gone\.jpg/,
    );
    expect(calls).toHaveLength(0);
  });

  it('fails when eBay answers without a picture URL', async () => {
    const adapter = createEbayAdapter({
      fetchImpl: () => Promise.resolve(Response.json({}, { status: 201 })),
      photos: await storageWith(['a.jpg']),
    });
    await expect(adapter.listingPort?.createListing('tok', payload(['a.jpg']))).rejects.toThrow(
      /imageUrl/,
    );
  });
});
