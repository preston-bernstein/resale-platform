import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { unwrap } from '#generic/errors.js';
import {
  buildTestJpegWithExif,
  createTestDb,
  insertTestItem,
  type TestDbContext,
  withTempDir,
} from '#test/pgTestDb.js';
import { errorOf } from '#test/resultError.js';
import {
  buildStorageKey,
  createPhonePairingToken,
  detectSupportedImageMime,
  exportInventoryCsv,
  InMemoryMediaStorage,
  inferImageMimeFromPath,
  LocalFilesystemMediaStorage,
  lookupBookByIsbn,
  lookupDiscogsRelease,
  normalizeIsbn,
  parseInventoryCsv,
  renderPairingQrSvg,
  S3MediaStorage,
  stripImageMetadata,
} from '../src/index.js';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

async function jpegWithGps() {
  const jpegWithExif = await buildTestJpegWithExif('GPS_LAT_33.7490_LON_-84.3880');
  expect(jpegWithExif.includes(Buffer.from('GPS_LAT'))).toBe(true);
  return jpegWithExif;
}

it('strips EXIF/GPS metadata and detects supported image types', async () => {
  const jpegWithExif = await jpegWithGps();
  const stripped = await stripImageMetadata(jpegWithExif, 'image/jpeg');
  expect(stripped.includes(Buffer.from('GPS_LAT'))).toBe(false);
  expect(stripped[0]).toBe(0xff);
  expect(stripped[1]).toBe(0xd8);
  expect(await detectSupportedImageMime(jpegWithExif)).toBe('image/jpeg');
  expect(await detectSupportedImageMime(Buffer.from('not-an-image'))).toBeNull();
  await expect(stripImageMetadata(Buffer.from('not-an-image'), 'image/jpeg')).rejects.toThrow(
    /Unsupported or unrecognized image/,
  );
  expect(inferImageMimeFromPath('photo.PNG')).toBe('image/png');
  expect(inferImageMimeFromPath('photo.webp')).toBe('image/webp');
  expect(inferImageMimeFromPath('photo.jpg')).toBe('image/jpeg');
});

it('stores photos safely in memory, S3 and local filesystem storage', async () => {
  const jpegWithExif = await jpegWithGps();
  const memStorage = new InMemoryMediaStorage();
  await memStorage.put('k.jpg', jpegWithExif, 'image/jpeg');
  expect(memStorage.objects.get('k.jpg')?.data.includes(Buffer.from('GPS_LAT'))).toBe(false);
  await memStorage.delete('k.jpg');
  expect(memStorage.objects.size).toBe(0);

  // S3MediaStorage (@aws-sdk/client-s3) strips EXIF before PutObjectCommand
  const sentCommands: unknown[] = [];
  const s3 = new S3MediaStorage({
    bucket: 'resale-media',
    client: {
      send: (cmd: unknown) => {
        sentCommands.push(cmd);
        return Promise.resolve({});
      },
    } as unknown as never,
  });
  await s3.put('tenant/item/p.jpg', jpegWithExif, 'image/jpeg');
  await s3.delete('tenant/item/p.jpg');
  expect(sentCommands).toHaveLength(2);

  await withTempDir('resale-media-', async (tmpDir) => {
    const storage = new LocalFilesystemMediaStorage(tmpDir);
    const photoId = '33333333-3333-4333-8333-333333333333';
    const itemId = '44444444-4444-4444-8444-444444444444';
    const key = buildStorageKey(ctx.tenantA, itemId, photoId, 'image/jpeg');
    await storage.put(key, jpegWithExif, 'image/jpeg');
    const written = await readFile(path.join(tmpDir, key));
    expect(written.includes(Buffer.from('GPS_LAT'))).toBe(false);

    // Path traversal rejected
    await expect(storage.put('../escape.jpg', jpegWithExif, 'image/jpeg')).rejects.toThrow(
      /Unsafe storage key/,
    );
  });
});

function jsonFetch(body: unknown): typeof fetch {
  return () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
}

it('looks up books by ISBN and Discogs releases, and validates ISBNs', async () => {
  const book = await lookupBookByIsbn(
    '978-0-441-17271-9',
    jsonFetch({
      'ISBN:9780441172719': {
        title: 'Dune',
        authors: [{ name: 'Frank Herbert' }],
        publishers: [{ name: 'Ace' }],
      },
    }),
  );
  expect(book).toEqual({
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    publisher: 'Ace',
  });

  // isbn3 check-digit validation + ISBN-10 -> ISBN-13 conversion
  expect(unwrap(normalizeIsbn('0-441-17271-7'))).toBe('9780441172719');
  expect(errorOf(normalizeIsbn('9780441172710')).message).toMatch(/Invalid ISBN/);

  const discogs = await lookupDiscogsRelease(
    123456,
    'ResalePlatform/1.0',
    'pat_123',
    jsonFetch({
      id: 123456,
      title: 'Kind of Blue',
      year: 1959,
      artists: [{ name: 'Miles Davis' }],
      formats: [{ name: 'Vinyl' }],
      labels: [{ name: 'Columbia', catno: 'CL 1355' }],
    }),
  );
  expect(discogs?.artist).toBe('Miles Davis');
  expect(discogs?.catalogNumber).toBe('CL 1355');
});

it('round-trips inventory CSV, renders pairing QR SVG, and keeps one active phone pairing token', async () => {
  // CSV round-trip (csv-parse + csv-stringify) & QR SVG rendering (qrcode)
  const csv = exportInventoryCsv([{ title: 'Dune, 1st Ed', price_cents: 10000 }]);
  expect(parseInventoryCsv(csv)).toEqual([{ title: 'Dune, 1st Ed', price_cents: '10000' }]);
  const qrSvg = await renderPairingQrSvg('https://homelab.local/pair/abc123');
  expect(qrSvg).toContain('<svg');

  // Phone pairing token single-active enforcement
  await ctx.asTenant(ctx.tenantA, async (tx) => {
    const itemId = await insertTestItem(tx, { title: 'Phone Test' });
    const t1 = await createPhonePairingToken(tx, itemId);
    const t2 = await createPhonePairingToken(tx, itemId);
    expect(t1.tokenId).not.toBe(t2.tokenId);
    const active = await tx.query<{ id: string }>(
      `SELECT id FROM inventory.phone_pairing_tokens WHERE item_id = $1 AND status = 'active'`,
      [itemId],
    );
    expect(active.rows).toEqual([{ id: t2.tokenId }]);
  });
});
