import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildTestJpegWithExif,
  createTestDb,
  type TestDbContext,
  withTempDir,
} from '#test/pgTestDb.js';
import { migrateLegacySqliteToPostgres } from '../src/legacy/migrateLegacySqlite.js';

describe('Domain 1: Inventory — Legacy SQLite Migration E2E', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('migrates a real resale-inventory SQLite database + photos idempotently with EXIF stripping', async () => {
    await withTempDir('resale-legacy-', async (tmpDir) => {
      const sqlitePath = path.join(tmpDir, 'inventory.db');
      const legacyPhotos = path.join(tmpDir, 'legacy-photos');
      const targetMedia = path.join(tmpDir, 'target-media');
      const sqlite = new DatabaseSync(sqlitePath);
      sqlite.exec(`
        CREATE TABLE tenants (id TEXT PRIMARY KEY, email TEXT NOT NULL);
        CREATE TABLE items (
          id TEXT PRIMARY KEY, tenant_id TEXT, category TEXT, title TEXT,
          acquisition_cost INTEGER, acquisition_date TEXT, status TEXT,
          listing_price INTEGER, sale_price INTEGER, sale_platform TEXT,
          sale_date TEXT, created_at TEXT, updated_at TEXT
        );
        CREATE TABLE book_details (item_id TEXT PRIMARY KEY, isbn TEXT, author TEXT, publisher TEXT, condition TEXT);
        CREATE TABLE clothing_details (
          item_id TEXT PRIMARY KEY, brand TEXT, size_label TEXT, weight_oz INTEGER,
          pit_to_pit_in REAL, length_in REAL, sleeve_length_in REAL, waist_in REAL,
          rise_in REAL, inseam_in REAL, leg_opening_in REAL, hip_in REAL, condition TEXT
        );
        CREATE TABLE electronics_details (
          item_id TEXT PRIMARY KEY, device_type TEXT, brand TEXT, model TEXT,
          processor TEXT, ram_gb INTEGER, storage_gb INTEGER, screen_size_in REAL,
          battery_health_pct INTEGER, battery_cycle_count INTEGER, condition TEXT
        );
        CREATE TABLE price_history (
          id TEXT PRIMARY KEY, item_id TEXT, previous_price INTEGER, new_price INTEGER, changed_at TEXT
        );
        CREATE TABLE item_photos (
          id TEXT PRIMARY KEY, item_id TEXT, path TEXT, sort_order INTEGER, created_at TEXT
        );
      `);

      const tId = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
      const bookId = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb';
      const shirtId = 'cccccccc-1111-4111-8111-cccccccccccc';
      const phId = 'dddddddd-1111-4111-8111-dddddddddddd';
      const photoId = 'eeeeeeee-1111-4111-8111-eeeeeeeeeeee';

      sqlite.prepare(`INSERT INTO tenants VALUES (?, ?)`).run(tId, 'preston@example.com');
      sqlite
        .prepare(`INSERT INTO items VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(
          bookId,
          tId,
          'book',
          'Refactoring',
          1000,
          '2026-01-10',
          'Sold',
          4000,
          3500,
          'eBay',
          '2026-02-01',
          '2026-01-10 10:00:00',
          '2026-02-01 12:00:00',
        );
      sqlite
        .prepare(`INSERT INTO book_details VALUES (?,?,?,?,?)`)
        .run(bookId, '9780134757599', 'Martin Fowler', 'Addison-Wesley', 'Very Good');
      sqlite
        .prepare(`INSERT INTO items VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(
          shirtId,
          tId,
          'clothing',
          'Patagonia Snap-T',
          1500,
          '2026-03-01',
          'Listed',
          6500,
          null,
          null,
          null,
          '2026-03-01 09:00:00',
          '2026-03-01 09:00:00',
        );
      sqlite
        .prepare(`INSERT INTO clothing_details VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(shirtId, 'Patagonia', 'M', 14, 22.5, 27.0, null, null, null, null, null, null, 'EUC');
      sqlite
        .prepare(`INSERT INTO price_history VALUES (?,?,?,?,?)`)
        .run(phId, shirtId, 7000, 6500, '2026-03-05 10:00:00');
      sqlite
        .prepare(`INSERT INTO item_photos VALUES (?,?,?,?,?)`)
        .run(photoId, shirtId, 'snap-t.jpg', 0, '2026-03-01 09:05:00');
      sqlite.close();

      await mkdir(legacyPhotos, { recursive: true });
      await writeFile(
        path.join(legacyPhotos, 'snap-t.jpg'),
        await buildTestJpegWithExif('GPS_SECRET_HOME_ADDR'),
      );

      const firstRun = await migrateLegacySqliteToPostgres({
        sqlitePath,
        legacyPhotosDir: legacyPhotos,
        targetMediaDir: targetMedia,
        pgPool: ctx.pool,
      });
      expect(firstRun).toEqual({
        tenantsMigrated: 1,
        itemsMigrated: 2,
        booksMigrated: 1,
        clothingMigrated: 1,
        electronicsMigrated: 0,
        priceHistoryMigrated: 1,
        photosMigrated: 1,
      });

      // Second run MUST be 100% idempotent
      const secondRun = await migrateLegacySqliteToPostgres({
        sqlitePath,
        legacyPhotosDir: legacyPhotos,
        targetMediaDir: targetMedia,
        pgPool: ctx.pool,
      });
      expect(secondRun.itemsMigrated).toBe(0);
      expect(secondRun.photosMigrated).toBe(0);

      await ctx.asTenant(tId, async (tx) => {
        const items = await tx.query<{
          id: string;
          sale_platform: string | null;
          weight_oz: number | null;
        }>(`SELECT id, sale_platform, weight_oz FROM inventory.items ORDER BY title`);
        expect(items.rows).toHaveLength(2);
        expect(items.rows.find((r) => r.id === bookId)?.sale_platform).toBe('ebay');
        expect(items.rows.find((r) => r.id === shirtId)?.weight_oz).toBe(14);

        const photoRow = await tx.query<{ storage_key: string }>(
          `SELECT storage_key FROM inventory.item_photos WHERE id = $1`,
          [photoId],
        );
        const storedBytes = await readFile(path.join(targetMedia, photoRow.rows[0]!.storage_key));
        expect(storedBytes.includes(Buffer.from('GPS_SECRET_HOME_ADDR'))).toBe(false);
      });
    });
  });
});
