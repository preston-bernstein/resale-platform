import { z } from 'zod';
import type { ChannelId, ItemCategory, ItemStatus } from '#product/coreTypes.js';
import {
  channelIdColumn,
  itemCategoryColumn,
  itemStatusColumn,
  jsonObjectColumn,
  manualTaskTypeColumn,
} from '#product/dbRows.js';
import type { ManualTaskType } from '../types.js';

export const manualTaskListRow = z.object({
  id: z.string(),
  channel_listing_id: z.string(),
  item_id: z.string(),
  item_title: z.string(),
  channel: channelIdColumn,
  external_url: z.string().nullable(),
  task_type: manualTaskTypeColumn,
  urgency: z.enum(['urgent', 'normal', 'low']),
  status: z.enum(['open', 'completed', 'dismissed']),
  payload_snapshot: jsonObjectColumn,
  submitted_external_url: z.string().nullable(),
  created_at: z.string(),
}) satisfies z.ZodType<ManualTaskListRow>;

export interface ManualTaskListRow {
  id: string;
  channel_listing_id: string;
  item_id: string;
  item_title: string;
  channel: ChannelId;
  external_url: string | null;
  task_type: ManualTaskType;
  urgency: 'urgent' | 'normal' | 'low';
  status: 'open' | 'completed' | 'dismissed';
  payload_snapshot: Record<string, unknown>;
  submitted_external_url: string | null;
  created_at: string;
}

export const itemListingSnapshotRow = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  category: itemCategoryColumn,
  status: itemStatusColumn,
  listing_price_cents: z.number().int().nullable(),
  floor_price_cents: z.number().int().nullable(),
}) satisfies z.ZodType<ItemListingSnapshotRow>;

export interface ItemListingSnapshotRow {
  id: string;
  title: string;
  description: string | null;
  category: ItemCategory;
  status: ItemStatus;
  listing_price_cents: number | null;
  floor_price_cents: number | null;
}
