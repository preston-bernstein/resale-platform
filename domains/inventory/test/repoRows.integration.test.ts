import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import {
  asDispatcher,
  insertRow,
  probesWithoutRows,
  type RowProbes,
  rowQueryNames,
} from '#test/rowProbe.js';
import * as queries from '../src/repo/itemQueryRepo.js';
import * as items from '../src/repo/itemRepo.js';
import * as writes from '../src/repo/itemWriteRepo.js';
import * as outbox from '../src/repo/outboxRepo.js';
import * as photos from '../src/repo/photoWriteRepo.js';

const REPO_DIR = fileURLToPath(new URL('../src/repo', import.meta.url));

async function seedListing(tx: DbClient, full: boolean) {
  const locationId = full
    ? await insertRow(tx, 'inventory.locations', { code: 'A1', label: 'Shelf', notes: 'n' })
    : null;
  const itemId = await insertRow(tx, 'inventory.items', {
    title: 'Blue Jacket',
    category: 'clothing',
    status: 'Listed',
    listing_price_cents: 4500,
    ...(full
      ? {
          internal_sku: 'SKU-1',
          description: 'd',
          location_id: locationId,
          floor_price_cents: 3000,
          auto_accept_price_cents: 4000,
          sale_price_cents: 4200,
          sale_platform: 'ebay',
          sale_date: '2030-01-02',
        }
      : {}),
  });
  const listingId = await insertRow(tx, 'listings.channel_listings', {
    item_id: itemId,
    channel: 'ebay',
    execution_mode: 'api',
    status: 'active',
    ...(full ? { external_listing_id: 'x1', external_url: 'https://e.test/x1' } : {}),
  });
  return { itemId, listingId };
}

async function seed(tx: DbClient, _tenant: string, full: boolean) {
  const { itemId } = await seedListing(tx, full);
  if (!full) await insertRow(tx, 'inventory.locations', { code: 'B2', label: 'Bin' });
  const photoId = await insertRow(tx, 'inventory.item_photos', {
    item_id: itemId,
    storage_key: 'k',
    mime_type: 'image/jpeg',
    ...(full ? { width_px: 1, height_px: 1, size_bytes: 1, alt_tag: 'a' } : {}),
  });
  return { itemId, photoId };
}

const probesFor = (ids: Awaited<ReturnType<typeof seed>>): RowProbes => {
  const { itemId, photoId } = ids;
  return {
    listItemRows: (tx) => queries.listItemRows(tx),
    findItemRowById: (tx) => queries.findItemRowById(tx, itemId),
    listItemPhotoRows: (tx) => queries.listItemPhotoRows(tx, itemId),
    findItemPhotoById: (tx) => queries.findItemPhotoById(tx, photoId),
    listLocationRows: (tx) => queries.listLocationRows(tx),
    lockItemStatus: (tx) => items.lockItemStatus(tx, itemId),
    lockItemExists: (tx) => items.lockItemExists(tx, itemId),
    insertPairingToken: (tx) =>
      items.insertPairingToken(tx, {
        itemId,
        tokenHash: 'f'.repeat(64),
        createdAt: new Date('2030-01-01T00:00:00Z'),
        expiresAt: new Date('2030-01-02T00:00:00Z'),
      }),
    insertItemRow: (tx) => writes.insertItemRow(tx, { title: 't', category: 'general' }),
    updateItemRow: (tx) => writes.updateItemRow(tx, itemId, { title: 'u' }),
    insertItemPhotoRow: (tx) =>
      writes.insertItemPhotoRow(tx, {
        id: randomUUID(),
        itemId,
        storageKey: 'k2',
        mimeType: 'image/png',
        sizeBytes: 1,
      }),
    updateItemPhotoRow: (tx) =>
      photos.updateItemPhotoRow(tx, photoId, { widthPx: 2, heightPx: 2, sizeBytes: 2 }),
    readOutboxEventsAfterCursor: (tx) =>
      asDispatcher(tx, () => outbox.readOutboxEventsAfterCursor(tx, 'probe', 10)),
  };
};

describe('every inventory query reads real rows through its schema', () => {
  let ctx: TestDbContext;
  beforeAll(async () => {
    ctx = await createTestDb();
  });
  afterAll(async () => {
    await ctx.pool.close();
  });

  it.each(['sparse', 'full'] as const)('parses %s rows', async (kind) => {
    const tenant = kind === 'sparse' ? ctx.tenantA : ctx.tenantB;
    const ids = await ctx.asTenant(tenant, (tx) => seed(tx, tenant, kind === 'full'));
    const probes = probesFor(ids);
    expect(Object.keys(probes).sort((a, b) => a.localeCompare(b))).toStrictEqual(
      rowQueryNames(REPO_DIR),
    );
    await expect(probesWithoutRows(ctx.pool, tenant, probes)).resolves.toStrictEqual([]);
  });
});
