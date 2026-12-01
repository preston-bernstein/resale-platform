import type { DatabaseSync } from 'node:sqlite';
import type { DbClient } from '#generic/db.js';

const CLOTHING_COLS = [
  'item_id',
  'tenant_id',
  'brand',
  'size_label',
  'pit_to_pit_in',
  'length_in',
  'sleeve_length_in',
  'waist_in',
  'rise_in',
  'inseam_in',
  'leg_opening_in',
  'hip_in',
  'condition',
] as const;

const ELEC_COLS = [
  'item_id',
  'tenant_id',
  'device_type',
  'brand',
  'model',
  'processor',
  'ram_gb',
  'storage_gb',
  'screen_size_in',
  'battery_health_pct',
  'battery_cycle_count',
  'condition',
] as const;

const placeholders = (n: number) => Array.from({ length: n }, (_, i) => `$${i + 1}`).join(',');

export function sqliteTableExists(sqlite: DatabaseSync, tableName: string): boolean {
  return (
    sqlite.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`).get(tableName) !=
    null
  );
}

export async function copySqliteTable<TRow>(
  sqlite: DatabaseSync,
  tableName: string,
  selectSql: string,
  insertRow: (row: TRow) => Promise<number | null>,
): Promise<number> {
  if (!sqliteTableExists(sqlite, tableName)) return 0;
  let migrated = 0;
  for (const row of sqlite.prepare(selectSql).all() as TRow[]) {
    if (((await insertRow(row)) ?? 0) > 0) migrated++;
  }
  return migrated;
}

function migrateBookSatellites(sqlite: DatabaseSync, tx: DbClient, defaultTenantId: string) {
  return copySqliteTable<Record<string, unknown>>(
    sqlite,
    'book_details',
    `SELECT b.item_id, COALESCE(i.tenant_id, '${defaultTenantId}') AS tenant_id, b.isbn, b.author, b.publisher, b.condition
     FROM book_details b JOIN items i ON i.id = b.item_id`,
    async (b) =>
      (
        await tx.query(
          `INSERT INTO inventory.book_details (item_id, tenant_id, isbn, author, publisher, condition)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (item_id) DO NOTHING`,
          [b['item_id'], b['tenant_id'], b['isbn'], b['author'], b['publisher'], b['condition']],
        )
      ).rowCount,
  );
}

function migrateClothingSatellites(sqlite: DatabaseSync, tx: DbClient, defaultTenantId: string) {
  return copySqliteTable<Record<string, unknown>>(
    sqlite,
    'clothing_details',
    `SELECT c.item_id, COALESCE(i.tenant_id, '${defaultTenantId}') AS tenant_id,
            c.brand, c.size_label, c.pit_to_pit_in, c.length_in, c.sleeve_length_in,
            c.waist_in, c.rise_in, c.inseam_in, c.leg_opening_in, c.hip_in, c.condition
     FROM clothing_details c JOIN items i ON i.id = c.item_id`,
    async (c) =>
      (
        await tx.query(
          `INSERT INTO inventory.clothing_details (${CLOTHING_COLS.join(', ')})
           VALUES (${placeholders(CLOTHING_COLS.length)}) ON CONFLICT (item_id) DO NOTHING`,
          CLOTHING_COLS.map((col) => c[col] ?? null),
        )
      ).rowCount,
  );
}

function migrateElectronicsSatellites(sqlite: DatabaseSync, tx: DbClient, defaultTenantId: string) {
  return copySqliteTable<Record<string, unknown>>(
    sqlite,
    'electronics_details',
    `SELECT e.item_id, COALESCE(i.tenant_id, '${defaultTenantId}') AS tenant_id,
            e.device_type, e.brand, e.model, e.processor, e.ram_gb, e.storage_gb,
            e.screen_size_in, e.battery_health_pct, e.battery_cycle_count, e.condition
     FROM electronics_details e JOIN items i ON i.id = e.item_id`,
    async (e) =>
      (
        await tx.query(
          `INSERT INTO inventory.electronics_details (${ELEC_COLS.join(', ')})
           VALUES (${placeholders(ELEC_COLS.length)}) ON CONFLICT (item_id) DO NOTHING`,
          ELEC_COLS.map((col) => (col === 'device_type' ? (e[col] ?? 'laptop') : (e[col] ?? null))),
        )
      ).rowCount,
  );
}

/**
 * Copies legacy SQLite category satellite tables (`book_details`, `clothing_details`, `electronics_details`).
 */
export async function migrateLegacySatellites(
  sqlite: DatabaseSync,
  tx: DbClient,
  defaultTenantId: string,
) {
  const booksMigrated = await migrateBookSatellites(sqlite, tx, defaultTenantId);
  const clothingMigrated = await migrateClothingSatellites(sqlite, tx, defaultTenantId);
  const electronicsMigrated = await migrateElectronicsSatellites(sqlite, tx, defaultTenantId);
  return { booksMigrated, clothingMigrated, electronicsMigrated };
}
