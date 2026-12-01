import { type Generated, Kysely, PostgresDialect } from 'kysely';
import type { Pool } from 'pg';
import type { ChannelId, ExecutionMode, ItemCategory, ItemStatus } from './coreTypes.js';

/**
 * Type-safe Kysely schema map for core cross-domain PostgreSQL tables.
 * Enables compile-time checked SQL queries via `kysely` (MIT) with zero ORM lock-in.
 */
export interface ResaleDatabase {
  'core.tenants': {
    id: Generated<string>;
    slug: string;
    email: string;
    display_name: string;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
  };
  'inventory.items': {
    id: Generated<string>;
    tenant_id: Generated<string>;
    category: ItemCategory;
    title: string;
    description: string | null;
    status: Generated<ItemStatus>;
    listing_price_cents: number | null;
    floor_price_cents: number | null;
    auto_accept_price_cents: number | null;
    sale_price_cents: number | null;
    sale_platform: ChannelId | null;
    sale_date: string | null;
  };
  'listings.channel_listings': {
    id: Generated<string>;
    tenant_id: Generated<string>;
    item_id: string;
    channel: ChannelId;
    execution_mode: ExecutionMode;
    status: string;
    external_listing_id: string | null;
    external_url: string | null;
  };
}

/**
 * Creates a type-safe `Kysely<DB>` instance over an existing `pg.Pool`.
 */
export function createKysely<DB = ResaleDatabase>(pgPool: Pool): Kysely<DB> {
  return new Kysely<DB>({
    dialect: new PostgresDialect({ pool: pgPool }),
  });
}
