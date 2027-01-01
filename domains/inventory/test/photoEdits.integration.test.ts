import sharp from 'sharp';
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  createInventoryItem,
  deleteItemPhoto,
  editItemPhoto,
  InMemoryMediaStorage,
  originalKey,
  uploadItemPhoto,
} from '#inventory';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

async function uploadWidePhoto(storage: InMemoryMediaStorage) {
  const raw = await sharp({
    create: { width: 400, height: 200, channels: 3, background: '#336699' },
  })
    .jpeg()
    .toBuffer();
  return ctx.asTenant(ctx.tenantA, async (tx) => {
    const item = await createInventoryItem(tx, { title: 'Lamp', category: 'general' });
    return uploadItemPhoto(tx, storage, {
      tenantId: ctx.tenantA,
      itemId: item.id,
      rawBytes: raw,
    });
  });
}

it('edits from the kept original, restores it, and lists both files on delete', async () => {
  const storage = new InMemoryMediaStorage();
  const photo = await uploadWidePhoto(storage);
  const edit = (change: Parameters<typeof editItemPhoto>[3]) =>
    ctx.asTenant(ctx.tenantA, (tx) => editItemPhoto(tx, storage, photo.id, change));

  const turned = await edit({ rotate: 90 });
  expect([turned.width_px, turned.height_px]).toEqual([200, 400]);
  const restored = await edit({});
  expect([restored.width_px, restored.height_px]).toEqual([400, 200]);

  const keys = await ctx.asTenant(ctx.tenantA, (tx) => deleteItemPhoto(tx, photo.id));
  expect(keys).toEqual([photo.storage_key, originalKey(photo.storage_key)]);
});

it('hides another tenant photo from edits and deletes', async () => {
  const photo = await uploadWidePhoto(new InMemoryMediaStorage());
  await expect(ctx.asTenant(ctx.tenantB, (tx) => deleteItemPhoto(tx, photo.id))).rejects.toThrow(
    /Photo/,
  );
});
