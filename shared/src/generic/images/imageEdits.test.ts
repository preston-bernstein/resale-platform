import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { editImage } from './imageEdits.js';

const block = (width: number, height: number, background: string) =>
  sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer();

/** A 200x100 dark item in the middle of a 1000x800 white backdrop. */
const shot = async () =>
  sharp(await block(1000, 800, '#ffffff'))
    .composite([{ input: await block(200, 100, '#202020'), left: 400, top: 350 }])
    .jpeg()
    .toBuffer();

const size = async (buf: Buffer) => {
  const { width, height } = await editImage(buf, {});
  return [width, height];
};

describe('editImage', () => {
  it('auto crops a plain backdrop and keeps a small margin', async () => {
    const out = await editImage(await shot(), { auto: true });
    expect(out.width).toBeGreaterThanOrEqual(200);
    expect(out.width).toBeLessThan(280);
    expect(out.height).toBeLessThan(180);
  });

  it('turns the photo a quarter and then cuts the chosen edges', async () => {
    const out = await editImage(await shot(), {
      rotate: 90,
      crop: { top: 10, right: 25, bottom: 0, left: 25 },
    });
    expect([out.width, out.height]).toEqual([400, 900]);
  });

  it('leaves the photo alone with no edits and when there is nothing to trim', async () => {
    expect(await size(await shot())).toEqual([1000, 800]);
    const plain = await editImage(await block(300, 200, '#ffffff'), { auto: true });
    expect([plain.width, plain.height]).toEqual([300, 200]);
  });
});
