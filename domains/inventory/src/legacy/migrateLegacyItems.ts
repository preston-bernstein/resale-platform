import type { DatabaseSync } from 'node:sqlite';
import type { DbClient } from '#generic/db.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '../types.js';
import { copySqliteTable, sqliteTableExists } from './migrateLegacySatellites.js';

const LEGACY_CHANNEL_ALIASES: Readonly<Record<string, ChannelId>> = {
  facebook: 'fb_marketplace',
  'facebook marketplace': 'fb_marketplace',
  local: 'local_cash',
  cash: 'local_cash',
};
const ISO_DATE_LEN = 10;

const ITEM_COLS = [
  'id',
  'tenant_id',
  'category',
  'title',
  'acquisition_cost',
  'acquisition_date',
  'status',
  'weight_oz',
  'listing_price',
  'sale_price',
  'sale_platform',
  'sale_date',
  'created_at',
  'updated_at',
] as const;

function normalizeChannel(raw: string | null): ChannelId | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return Object.hasOwn(CHANNEL_CATALOG, key)
    ? (key as ChannelId)
    : (LEGACY_CHANNEL_ALIASES[key] ?? 'other');
}

const placeholders = (n: number) => Array.from({ length: n }, (_, i) => `$${i + 1}`).join(',');

function mapLegacyItemColumn(
  col: (typeof ITEM_COLS)[number],
  it: Record<string, unknown>,
  defaults: { tenantId: string; todayIso: string },
): unknown {
  if (col === 'sale_platform') return normalizeChannel((it[col] as string | null) ?? null);
  const val = it[col];
  if (val != null) return val;
  if (col === 'tenant_id') return defaults.tenantId;
  if (col === 'acquisition_cost') return 0;
  if (col === 'acquisition_date') return defaults.todayIso;
  if (col === 'status') return 'Unlisted';
  return null;
}

export function migrateLegacyItems(
  sqlite: DatabaseSync,
  tx: DbClient,
  defaultTenantId: string,
): Promise<number> {
  const defaults = {
    tenantId: defaultTenantId,
    todayIso: new Date().toISOString().slice(0, ISO_DATE_LEN),
  };
  const hasClothing = sqliteTableExists(sqlite, 'clothing_details');
  const selectSql = hasClothing
    ? `SELECT i.id, i.tenant_id, i.category, i.title, i.acquisition_cost, i.acquisition_date,
              i.status, c.weight_oz AS weight_oz, i.listing_price, i.sale_price, i.sale_platform,
              i.sale_date, i.created_at, i.updated_at
       FROM items i LEFT JOIN clothing_details c ON c.item_id = i.id`
    : `SELECT id, tenant_id, category, title, acquisition_cost, acquisition_date,
              status, NULL AS weight_oz, listing_price, sale_price, sale_platform,
              sale_date, created_at, updated_at
       FROM items`;
  return copySqliteTable<Record<string, unknown>>(
    sqlite,
    { tableName: 'items', selectSql },
    async (it) =>
      (
        await tx.query(
          `INSERT INTO inventory.items (
             id, tenant_id, category, title, acquisition_cost_cents, acquisition_date,
             status, weight_oz, listing_price_cents, sale_price_cents, sale_platform, sale_date, created_at, updated_at
           ) VALUES (${placeholders(ITEM_COLS.length)}) ON CONFLICT (id) DO NOTHING`,
          ITEM_COLS.map((c) => mapLegacyItemColumn(c, it, defaults)),
        )
      ).rowCount,
  );
}
