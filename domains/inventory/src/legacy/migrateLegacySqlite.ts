import { DatabaseSync } from 'node:sqlite';
import slugify from '@sindresorhus/slugify';
import type { DbClient, DbPool } from '#generic/db.js';
import { LocalFilesystemMediaStorage } from '../services/media.js';
import { migrateLegacyItems } from './migrateLegacyItems.js';
import { migrateLegacyPhotos } from './migrateLegacyPhotos.js';
import { copySqliteTable, migrateLegacySatellites } from './migrateLegacySatellites.js';

export interface LegacyMigrationSummary {
  tenantsMigrated: number;
  itemsMigrated: number;
  booksMigrated: number;
  clothingMigrated: number;
  electronicsMigrated: number;
  priceHistoryMigrated: number;
  photosMigrated: number;
}

const DEFAULT_TENANT_ID = '00000000-0000-4000-8000-000000000000';
const MAX_TENANT_SLUG_LEN = 50;
const FALLBACK_SLUG_ID_LEN = 8;

function migrateTenants(sqlite: DatabaseSync, tx: DbClient) {
  const usedSlugs = new Set<string>(['default']);
  return copySqliteTable<{ id: string; email: string }>(
    sqlite,
    { tableName: 'tenants', selectSql: `SELECT id, email FROM tenants` },
    async (t) => {
      const idPrefix = t.id.slice(0, FALLBACK_SLUG_ID_LEN).toLowerCase();
      const baseSlug = slugify(t.email.split('@')[0] ?? '', { separator: '_' })
        .replace(/^[^a-z0-9]+/, '')
        .slice(0, MAX_TENANT_SLUG_LEN);
      const rawSlug = baseSlug || `tenant_${idPrefix}`;
      const uniqueSlug = usedSlugs.has(rawSlug) ? `${rawSlug}_${idPrefix}` : rawSlug;
      usedSlugs.add(uniqueSlug);
      const res = await tx.query(
        `INSERT INTO core.tenants (id, slug, email, display_name) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
        [t.id, uniqueSlug, t.email, t.email],
      );
      await tx.query(`SELECT inventory.seed_default_vocab($1)`, [t.id]);
      return res.rowCount;
    },
  );
}

function migratePriceHistory(sqlite: DatabaseSync, tx: DbClient) {
  return copySqliteTable<Record<string, unknown>>(
    sqlite,
    {
      tableName: 'price_history',
      selectSql: `SELECT p.id, p.item_id, COALESCE(i.tenant_id, ?) AS tenant_id,
                         p.previous_price, p.new_price, p.changed_at
                  FROM price_history p JOIN items i ON i.id = p.item_id`,
      params: [DEFAULT_TENANT_ID],
    },
    async (p) =>
      (
        await tx.query(
          `INSERT INTO inventory.price_history (id, tenant_id, item_id, field_name, previous_cents, new_cents, changed_at)
           VALUES ($1,$2,$3,'listing_price_cents',$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
          [
            p['id'],
            p['tenant_id'],
            p['item_id'],
            p['previous_price'],
            p['new_price'],
            p['changed_at'],
          ],
        )
      ).rowCount,
  );
}

/**
 * Idempotent, read-only-source migration from legacy SQLite (`inventory.db`) + photos into PostgreSQL.
 */
export async function migrateLegacySqliteToPostgres(params: {
  sqlitePath: string;
  legacyPhotosDir?: string;
  targetMediaDir?: string;
  pgPool: DbPool;
}): Promise<LegacyMigrationSummary> {
  const sqlite = new DatabaseSync(params.sqlitePath, { readOnly: true });
  const mediaStorage = params.targetMediaDir
    ? new LocalFilesystemMediaStorage(params.targetMediaDir)
    : null;
  try {
    return await params.pgPool.transaction(async (tx) => {
      const tenantsMigrated = await migrateTenants(sqlite, tx);
      const itemsMigrated = await migrateLegacyItems(sqlite, tx, DEFAULT_TENANT_ID);
      const satellites = await migrateLegacySatellites(sqlite, tx, DEFAULT_TENANT_ID);
      const priceHistoryMigrated = await migratePriceHistory(sqlite, tx);
      const photosMigrated = await migrateLegacyPhotos({
        sqlite,
        tx,
        defaultTenantId: DEFAULT_TENANT_ID,
        mediaStorage,
        legacyPhotosDir: params.legacyPhotosDir,
      });
      return {
        tenantsMigrated,
        itemsMigrated,
        ...satellites,
        priceHistoryMigrated,
        photosMigrated,
      };
    });
  } finally {
    sqlite.close();
  }
}
