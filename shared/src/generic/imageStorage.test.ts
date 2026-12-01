import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  detectSupportedImageMime,
  InMemoryImageStorage,
  inferImageMimeFromPath,
  LocalFilesystemImageStorage,
  stripImageMetadata,
} from './imageStorage.js';

describe('shared/generic/imageStorage', () => {
  it('validates magic bytes, strips EXIF metadata, and guards local filesystem traversal', async () => {
    expect(inferImageMimeFromPath('photo.PNG')).toBe('image/png');
    expect(inferImageMimeFromPath('photo.webp')).toBe('image/webp');
    expect(inferImageMimeFromPath('photo.jpg')).toBe('image/jpeg');

    const rawJpeg = await sharp({
      create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 50, b: 20 } },
    })
      .withMetadata({ exif: { IFD0: { Make: 'SecretCamera' } } })
      .jpeg()
      .toBuffer();

    expect(await detectSupportedImageMime(rawJpeg)).toBe('image/jpeg');
    expect(await detectSupportedImageMime(Buffer.from('not-an-image'))).toBeNull();
    await expect(stripImageMetadata(Buffer.alloc(0), 'image/jpeg')).rejects.toThrow(
      /must not be empty/,
    );
    await expect(stripImageMetadata(Buffer.from('plain text'), 'image/jpeg')).rejects.toThrow(
      /Unsupported or unrecognized/,
    );

    const strippedPng = await stripImageMetadata(rawJpeg, 'image/png');
    expect(await detectSupportedImageMime(strippedPng)).toBe('image/png');
    const strippedWebp = await stripImageMetadata(rawJpeg, 'image/webp');
    expect(await detectSupportedImageMime(strippedWebp)).toBe('image/webp');

    const mem = new InMemoryImageStorage();
    const putRes = await mem.put('a/b.jpg', rawJpeg, 'image/jpeg');
    expect(putRes.sizeBytes).toBeGreaterThan(0);
    const meta = await sharp(mem.objects.get('a/b.jpg')!.data).metadata();
    expect(meta.exif).toBeUndefined();
    await mem.delete('a/b.jpg');
    expect(mem.objects.size).toBe(0);

    const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'img-store-'));
    try {
      const fsStore = new LocalFilesystemImageStorage(tmpRoot);
      await expect(fsStore.put('../escape.jpg', rawJpeg, 'image/jpeg')).rejects.toThrow(/Unsafe/);
      await fsStore.put('t1/i1/p1.jpg', rawJpeg, 'image/jpeg');
      await fsStore.delete('t1/i1/p1.jpg');
      await fsStore.delete('t1/i1/missing.jpg');
    } finally {
      await rm(tmpRoot, { recursive: true, force: true });
    }
  });
});
