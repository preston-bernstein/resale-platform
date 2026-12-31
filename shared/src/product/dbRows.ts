import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import { ALL_ITEM_CATEGORIES, type ChannelId, type ItemStatus } from './coreTypes.js';

/** Runs `sql` and parses every row with `schema`. Errors name columns, never values. */
export async function queryRows<T>(
  db: DbClient,
  schema: z.ZodType<T>,
  sql: string,
  params?: readonly unknown[],
): Promise<T[]> {
  const res = await db.query(sql, params);
  return res.rows.map((row) => {
    const parsed = schema.safeParse(row);
    if (parsed.success) return parsed.data;
    const columns = parsed.error.issues.map((issue) => issue.path.join('.') || '(row)').join(', ');
    throw new Error(`Database row does not match its schema: ${columns}`);
  });
}

/** The first row of `sql`, parsed, or `null` when it returns none. */
export async function queryRow<T>(
  db: DbClient,
  schema: z.ZodType<T>,
  sql: string,
  params?: readonly unknown[],
): Promise<T | null> {
  return (await queryRows(db, schema, sql, params))[0] ?? null;
}

// NOTE: column shapes as the `pg` driver returns them. Each enum mirrors a CHECK constraint or seed table.
/** `bigint` and `bigserial` arrive as text. */
export const bigintColumn = z.string().regex(/^\d+$/).transform(Number);
export const timestamptzColumn = z.date();
export const byteaColumn = z.instanceof(Uint8Array);
/** A free-form `jsonb` object. Any other JSON value reads as empty. */
export const jsonObjectColumn = z.record(z.string(), z.unknown()).catch({});

const CHANNEL_IDS = [
  'craigslist',
  'depop',
  'discogs',
  'ebay',
  'etsy',
  'fb_marketplace',
  'grailed',
  'local_cash',
  'mercari',
  'offerup',
  'other',
  'poshmark',
  'reverb',
  'swappa',
  'vinted',
] as const satisfies readonly ChannelId[];
const ITEM_STATUSES = [
  'Unlisted',
  'Listed',
  'Sale Pending',
  'Sold',
  'Removed',
  'Donated',
  'Discarded',
] as const satisfies readonly ItemStatus[];

export const channelIdColumn = z.enum(CHANNEL_IDS);
export const itemStatusColumn = z.enum(ITEM_STATUSES);
export const itemCategoryColumn = z.enum(ALL_ITEM_CATEGORIES);
export const executionModeColumn = z.enum(['api', 'assisted', 'automated']);
export const bindingModeColumn = z.enum([
  'binding_instant',
  'binding_payment_pending',
  'non_binding',
]);
export const environmentColumn = z.enum(['sandbox', 'draft_only', 'production']);
export const listingStatusColumn = z.enum([
  'draft',
  'queued',
  'active',
  'stale',
  'paused',
  'delist_pending',
  'delisted',
  'sold_here',
  'error',
]);
export const manualTaskTypeColumn = z.enum([
  'publish',
  'update_price',
  'update_details',
  'pause',
  'delist',
  'relist_reminder',
]);
export const syncJobTypeColumn = z.enum(['publish', 'reconcile', 'pause', 'resume', 'delist']);
export const reservationKindColumn = z.enum([
  'api_accept_inflight',
  'payment_pending',
  'local_pickup',
]);

const integer = z.number().int();

/** The money columns of `inventory.items` that several queries select together. */
export const itemPriceColumns = {
  acquisition_cost_cents: integer,
  listing_price_cents: integer.nullable(),
  floor_price_cents: integer.nullable(),
};
/** The text columns of `inventory.items` that several queries select together. */
export const itemTextColumns = {
  id: z.string(),
  internal_sku: z.string().nullable(),
  category: itemCategoryColumn,
  title: z.string(),
  description: z.string().nullable(),
  status: itemStatusColumn,
};

/** The one-column row of an `INSERT ... RETURNING id`. */
export const idRow = z.object({ id: z.string() });
