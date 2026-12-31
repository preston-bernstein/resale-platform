import { z } from 'zod';
import type { ChannelId, ItemStatus } from '#product/coreTypes.js';
import { channelIdColumn, executionModeColumn, itemStatusColumn } from '#product/dbRows.js';

export const lockedSaleItemRow = z.object({
  id: z.string(),
  title: z.string(),
  status: itemStatusColumn,
  sale_platform: channelIdColumn.nullable(),
}) satisfies z.ZodType<LockedSaleItemRow>;

export interface LockedSaleItemRow {
  id: string;
  title: string;
  status: ItemStatus;
  sale_platform: ChannelId | null;
}

export const siblingListingRow = z.object({
  id: z.string(),
  channel: channelIdColumn,
  execution_mode: executionModeColumn,
  external_url: z.string().nullable(),
}) satisfies z.ZodType<SiblingListingRow>;

export interface SiblingListingRow {
  id: string;
  channel: ChannelId;
  execution_mode: 'api' | 'assisted' | 'automated';
  external_url: string | null;
}
