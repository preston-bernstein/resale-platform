import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import { itemStatusColumn, queryRow } from '#product/dbRows.js';

const localChatItemRow = z.object({
  id: z.string(),
  title: z.string(),
  status: itemStatusColumn,
  listing_price_cents: z.number().int().nullable(),
  floor_price_cents: z.number().int().nullable(),
  auto_accept_price_cents: z.number().int().nullable(),
});

export type LocalChatItemRow = z.infer<typeof localChatItemRow>;

export async function findLocalChatItemRow(
  tx: DbClient,
  itemId: string,
): Promise<LocalChatItemRow | null> {
  return queryRow(
    tx,
    localChatItemRow,
    `SELECT id, title, status, listing_price_cents, floor_price_cents, auto_accept_price_cents
     FROM inventory.items WHERE id = $1`,
    [itemId],
  );
}
