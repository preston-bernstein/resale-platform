import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { normalizeMasterPhoto } from './imageSanitizer.js';

const canvas = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 9, g: 90, b: 200 } } });

describe('normalizeMasterPhoto', () => {
  it('shrinks the longest edge to 1600px and returns a JPEG without EXIF', async () => {
    const raw = await canvas(3200, 2400)
      .withMetadata({ exif: { IFD0: { Make: 'SecretCamera' } } })
      .png()
      .toBuffer();
    const master = await normalizeMasterPhoto(raw);
    const meta = await sharp(master.data).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1600, 1200]);
    expect([master.width, master.height]).toEqual([1600, 1200]);
    expect(meta.exif).toBeUndefined();
  });

  it('never enlarges a small photo', async () => {
    const master = await normalizeMasterPhoto(await canvas(400, 300).jpeg().toBuffer());
    expect([master.width, master.height]).toEqual([400, 300]);
  });

  it('refuses bytes that are not an image', async () => {
    await expect(normalizeMasterPhoto(Buffer.from('plain text'))).rejects.toThrow(/Unsupported/);
  });
});
