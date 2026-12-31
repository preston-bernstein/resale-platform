import { z } from 'zod';
import { channelIdColumn } from '#product/dbRows.js';

export const threadSummaryRow = z.object({
  id: z.string(),
  version: z.number().int(),
  round_count: z.number().int(),
}) satisfies z.ZodType<ThreadSummaryRow>;
export interface ThreadSummaryRow {
  id: string;
  version: number;
  round_count: number;
}

export const openThreadRow = z.object({
  channel: channelIdColumn,
  latest_buyer_offer_cents: z.number().int().nullable(),
});

export const lockedThreadRow = z.object({ version: z.number().int(), status: z.string() });

export const competingThreadRow = z.object({ id: z.string(), version: z.number().int() });
