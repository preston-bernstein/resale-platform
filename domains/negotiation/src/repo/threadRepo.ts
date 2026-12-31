import {
  competingThreadRow,
  lockedThreadRow,
  openThreadRow,
  type ThreadSummaryRow,
  threadSummaryRow,
} from './threadRows.js';

export type { ThreadSummaryRow } from './threadRows.js';

import type { z } from 'zod';
import { type DbClient, requireFirstRow } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import { queryRow, queryRows } from '#product/dbRows.js';
import type { BindingMode } from '../types.js';

export {
  findOfferEventThreadId,
  insertBuyerOfferEventRow,
  insertSellerOfferEventRow,
} from './offerEventRepo.js';

export interface UpsertOpenThreadInput {
  itemId: string;
  channelListingId: string;
  channel: ChannelId;
  externalThreadId: string;
  buyerHandle: string;
  bindingMode: BindingMode;
  buyerOfferCents: number;
  expiresAt?: Date | null;
}

export async function findThreadSummaryById(
  tx: DbClient,
  threadId: string,
): Promise<ThreadSummaryRow> {
  const res = await queryRows(
    tx,
    threadSummaryRow,
    `SELECT id, version, round_count FROM negotiation.threads WHERE id = $1`,
    [threadId],
  );
  return requireFirstRow(res, 'findThreadSummaryById');
}

export async function findThreadSummaryByExternal(
  tx: DbClient,
  channel: ChannelId,
  externalThreadId: string,
): Promise<ThreadSummaryRow> {
  const res = await queryRows(
    tx,
    threadSummaryRow,
    `SELECT id, version, round_count FROM negotiation.threads
     WHERE channel = $1 AND external_thread_id = $2`,
    [channel, externalThreadId],
  );
  return requireFirstRow(res, 'findThreadSummaryByExternal');
}

export async function upsertOpenThreadRow(
  tx: DbClient,
  input: UpsertOpenThreadInput,
): Promise<ThreadSummaryRow | null> {
  return queryRow(
    tx,
    threadSummaryRow,
    `INSERT INTO negotiation.threads (
       item_id, channel_listing_id, channel, external_thread_id, buyer_handle,
       binding_mode, status, current_turn, round_count, latest_buyer_offer_cents, expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, 'open', 'seller', 1, $7, $8)
     ON CONFLICT (tenant_id, channel, external_thread_id) WHERE external_thread_id IS NOT NULL DO UPDATE SET
       status = 'open', current_turn = 'seller', round_count = negotiation.threads.round_count + 1,
       latest_buyer_offer_cents = excluded.latest_buyer_offer_cents,
       expires_at = COALESCE(excluded.expires_at, negotiation.threads.expires_at),
       version = negotiation.threads.version + 1
     WHERE negotiation.threads.status IN ('open','awaiting_review')
     RETURNING id, version, round_count`,
    [
      input.itemId,
      input.channelListingId,
      input.channel,
      input.externalThreadId,
      input.buyerHandle,
      input.bindingMode,
      input.buyerOfferCents,
      input.expiresAt?.toISOString() ?? null,
    ],
  );
}

export async function listOpenItemThreads(
  tx: DbClient,
  itemId: string,
): Promise<z.infer<typeof openThreadRow>[]> {
  return queryRows(
    tx,
    openThreadRow,
    `SELECT channel, latest_buyer_offer_cents FROM negotiation.threads
     WHERE item_id = $1 AND status IN ('open','awaiting_review')`,
    [itemId],
  );
}

export async function updateThreadOccRow(
  tx: DbClient,
  params: {
    threadId: string;
    expectedVersion: number;
    newStatus: string;
    newTurn: string;
    sellerCounterCents?: number;
  },
): Promise<boolean> {
  const upd = await tx.query(
    `UPDATE negotiation.threads
     SET status = $3, current_turn = $4,
         latest_seller_counter_cents = COALESCE($5, latest_seller_counter_cents),
         version = version + 1
     WHERE id = $1 AND version = $2`,
    [
      params.threadId,
      params.expectedVersion,
      params.newStatus,
      params.newTurn,
      params.sellerCounterCents ?? null,
    ],
  );
  return (upd.rowCount ?? 0) > 0;
}

export async function lockThreadForSaga(
  tx: DbClient,
  threadId: string,
): Promise<{ version: number; status: string } | null> {
  return queryRow(
    tx,
    lockedThreadRow,
    `SELECT version, status FROM negotiation.threads WHERE id = $1 FOR UPDATE`,
    [threadId],
  );
}

export async function lockCompetingOpenThreads(
  tx: DbClient,
  itemId: string,
  excludeThreadId: string,
): Promise<{ id: string; version: number }[]> {
  return queryRows(
    tx,
    competingThreadRow,
    `SELECT id, version FROM negotiation.threads
     WHERE item_id = $1 AND id <> $2 AND status IN ('open','awaiting_review')
     FOR UPDATE`,
    [itemId, excludeThreadId],
  );
}
