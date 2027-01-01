import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import { queryRow, queryRows } from '#product/dbRows.js';
import type { InboxMessageRow } from '../types.js';

const DEFAULT_INBOX_LIMIT = 20;

const inboxRow = z.object({
  id: z.string(),
  external_thread_id: z.string(),
  external_message_id: z.string(),
  external_listing_id: z.string().nullable(),
  buyer_handle: z.string(),
  body: z.string(),
  thread_url: z.string().nullable(),
  status: z.enum(['pending', 'replied', 'needs_review', 'ignored']),
  reply_body: z.string().nullable(),
  policy_action: z.string().nullable(),
});

export async function insertInboxMessageRow(
  tx: DbClient,
  params: {
    connectionId: string;
    channel: string;
    externalThreadId: string;
    externalMessageId: string;
    externalListingId: string | null;
    buyerHandle: string;
    body: string;
    threadUrl: string | null;
  },
): Promise<InboxMessageRow | null> {
  return queryRow(
    tx,
    inboxRow,
    `INSERT INTO channels.facebook_inbox_messages (
       connection_id, channel, external_thread_id, external_message_id,
       external_listing_id, buyer_handle, body, thread_url
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (tenant_id, channel, external_message_id) DO NOTHING
     RETURNING id, external_thread_id, external_message_id, external_listing_id,
               buyer_handle, body, thread_url, status, reply_body, policy_action`,
    [
      params.connectionId,
      params.channel,
      params.externalThreadId,
      params.externalMessageId,
      params.externalListingId,
      params.buyerHandle,
      params.body,
      params.threadUrl,
    ],
  );
}

export async function listPendingInboxRows(
  tx: DbClient,
  channel: string,
  limit = DEFAULT_INBOX_LIMIT,
): Promise<InboxMessageRow[]> {
  return queryRows(
    tx,
    inboxRow,
    `SELECT id, external_thread_id, external_message_id, external_listing_id,
            buyer_handle, body, thread_url, status, reply_body, policy_action
     FROM channels.facebook_inbox_messages
     WHERE channel = $1 AND status = 'pending'
     ORDER BY created_at ASC, id ASC LIMIT $2`,
    [channel, limit],
  );
}

export async function markInboxRow(
  tx: DbClient,
  params: {
    id: string;
    status: 'replied' | 'needs_review' | 'ignored';
    replyBody?: string | null;
    policyAction?: string | null;
  },
): Promise<void> {
  await tx.query(
    `UPDATE channels.facebook_inbox_messages
     SET status = $2, reply_body = $3, policy_action = $4
     WHERE id = $1`,
    [params.id, params.status, params.replyBody ?? null, params.policyAction ?? null],
  );
}

export async function countRepliedThreadRows(
  tx: DbClient,
  channel: string,
  externalThreadId: string,
): Promise<number> {
  const res = await queryRow(
    tx,
    z.object({ cnt: z.number().int() }),
    `SELECT count(*)::int AS cnt FROM channels.facebook_inbox_messages
     WHERE channel = $1 AND external_thread_id = $2 AND status = 'replied'`,
    [channel, externalThreadId],
  );
  return res?.cnt ?? 0;
}
