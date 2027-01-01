import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import type { ChannelId, ExecutionMode, ItemCategory, ItemStatus } from '#product/coreTypes.js';
import {
  channelIdColumn,
  executionModeColumn,
  itemCategoryColumn,
  itemStatusColumn,
  queryRow,
} from '#product/dbRows.js';
import type { ChannelListingRef } from '../types.js';

const automationListingContextRow = z.object({
  channel_listing_id: z.string(),
  channel: channelIdColumn,
  execution_mode: executionModeColumn,
  listing_status: z.string(),
  external_listing_id: z.string().nullable(),
  external_url: z.string().nullable(),
  channel_price_cents: z.number().int().nullable(),
  channel_title: z.string().nullable(),
  item_id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  category: itemCategoryColumn,
  item_status: itemStatusColumn,
  listing_price_cents: z.number().int().nullable(),
  photo_keys: z.array(z.string()),
}) satisfies z.ZodType<AutomationListingContextRow>;

export interface AutomationListingContextRow {
  channel_listing_id: string;
  channel: ChannelId;
  execution_mode: ExecutionMode;
  listing_status: string;
  external_listing_id: string | null;
  external_url: string | null;
  channel_price_cents: number | null;
  channel_title: string | null;
  item_id: string;
  title: string;
  description: string | null;
  category: ItemCategory;
  item_status: ItemStatus;
  listing_price_cents: number | null;
  photo_keys: string[];
}

export async function findAutomationListingContextRow(
  tx: DbClient,
  channelListingId: string,
): Promise<AutomationListingContextRow | null> {
  return queryRow(
    tx,
    automationListingContextRow,
    `SELECT cl.id AS channel_listing_id, cl.channel, cl.execution_mode,
            cl.status AS listing_status, cl.external_listing_id, cl.external_url,
            cl.channel_price_cents, cl.channel_title,
            i.id AS item_id, i.title, i.description, i.category,
            i.status AS item_status, i.listing_price_cents,
            COALESCE(
              (SELECT json_agg(p.storage_key ORDER BY p.sort_order ASC, p.created_at ASC)
               FROM inventory.item_photos p
               WHERE p.item_id = i.id),
              '[]'::json
            ) AS photo_keys
     FROM listings.channel_listings cl
     JOIN inventory.items i ON i.tenant_id = cl.tenant_id AND i.id = cl.item_id
     WHERE cl.id = $1`,
    [channelListingId],
  );
}

export async function applyAutomationPublishRow(
  tx: DbClient,
  params: {
    channelListingId: string;
    externalListingId: string;
    externalUrl: string | null;
    priceCents: number;
    title: string;
  },
): Promise<void> {
  await tx.query(
    `UPDATE listings.channel_listings
     SET status = 'active',
         external_listing_id = $2,
         external_url = COALESCE($3, external_url),
         channel_price_cents = $4,
         channel_title = $5,
         listed_at = COALESCE(listed_at, now()),
         last_synced_at = now(),
         last_error = NULL
     WHERE id = $1`,
    [
      params.channelListingId,
      params.externalListingId,
      params.externalUrl,
      params.priceCents,
      params.title,
    ],
  );
}

export async function applyAutomationMutationRow(
  tx: DbClient,
  params: { channelListingId: string; nextStatus: string },
): Promise<void> {
  await tx.query(
    `UPDATE listings.channel_listings
     SET status = $2,
         last_synced_at = now(),
         last_error = NULL,
         delisted_at = CASE WHEN $2 = 'delisted' THEN COALESCE(delisted_at, now()) ELSE delisted_at END
     WHERE id = $1`,
    [params.channelListingId, params.nextStatus],
  );
}

export async function deferAutomationJobRow(
  tx: DbClient,
  params: { channelListingId: string; reason: string },
): Promise<void> {
  await tx.query(`UPDATE listings.channel_listings SET last_error = $2 WHERE id = $1`, [
    params.channelListingId,
    params.reason,
  ]);
}

const channelListingRefRow = z.object({
  id: z.string(),
  itemId: z.string(),
  status: z.string(),
}) satisfies z.ZodType<ChannelListingRef>;

export async function findChannelListingByExternalIdRow(
  tx: DbClient,
  channel: string,
  externalListingId: string,
): Promise<ChannelListingRef | null> {
  return queryRow(
    tx,
    channelListingRefRow,
    `SELECT id, item_id AS "itemId", status FROM listings.channel_listings
     WHERE channel = $1 AND external_listing_id = $2`,
    [channel, externalListingId],
  );
}
