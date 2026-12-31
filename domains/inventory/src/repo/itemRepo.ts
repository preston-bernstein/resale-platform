import { z } from 'zod';
import { type DbClient, requireFirstRow } from '#generic/db.js';
import { idRow, itemStatusColumn, queryRow, queryRows } from '#product/dbRows.js';
import type { ChannelId, ItemStatus } from '../types.js';

export interface SaleFinalization {
  salePriceCents: number;
  salePlatform: ChannelId;
  /** ISO-8601 calendar date (`YYYY-MM-DD`). */
  saleDate: string;
}

const statusRow = z.object({ status: itemStatusColumn });

export async function lockItemStatus(tx: DbClient, itemId: string): Promise<ItemStatus | null> {
  const res = await queryRow(
    tx,
    statusRow,
    `SELECT status FROM inventory.items WHERE id = $1 FOR UPDATE`,
    [itemId],
  );
  return res?.status ?? null;
}

export async function updateItemStatus(
  tx: DbClient,
  itemId: string,
  status: ItemStatus,
): Promise<void> {
  await tx.query(`UPDATE inventory.items SET status = $2 WHERE id = $1`, [itemId, status]);
}

export async function updateItemSold(
  tx: DbClient,
  itemId: string,
  sale: SaleFinalization,
): Promise<void> {
  await tx.query(
    `UPDATE inventory.items
     SET status = 'Sold', sale_price_cents = $2, sale_platform = $3, sale_date = $4
     WHERE id = $1`,
    [itemId, sale.salePriceCents, sale.salePlatform, sale.saleDate],
  );
}

export async function lockItemExists(tx: DbClient, itemId: string): Promise<boolean> {
  const locked = await queryRows(
    tx,
    idRow,
    `SELECT id FROM inventory.items WHERE id = $1 FOR UPDATE`,
    [itemId],
  );
  return locked.length > 0;
}

export async function endActivePairingTokens(tx: DbClient, itemId: string): Promise<void> {
  await tx.query(
    `UPDATE inventory.phone_pairing_tokens
     SET status = 'ended'
     WHERE item_id = $1 AND status = 'active'`,
    [itemId],
  );
}

export async function insertPairingToken(
  tx: DbClient,
  params: { itemId: string; tokenHash: string; createdAt: Date; expiresAt: Date },
): Promise<string> {
  const inserted = await queryRows(
    tx,
    idRow,
    `INSERT INTO inventory.phone_pairing_tokens (item_id, token_hash, status, created_at, expires_at)
     VALUES ($1, $2, 'active', $3, $4)
     RETURNING id`,
    [
      params.itemId,
      params.tokenHash,
      params.createdAt.toISOString(),
      params.expiresAt.toISOString(),
    ],
  );
  return requireFirstRow(inserted, 'insertPairingToken').id;
}
