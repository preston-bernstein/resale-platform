import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import { queryRow } from '#product/dbRows.js';

const threadRefRow = z.object({ thread_id: z.string() });

export async function findOfferEventThreadId(
  tx: DbClient,
  idempotencyKey: string,
): Promise<string | null> {
  const res = await queryRow(
    tx,
    threadRefRow,
    `SELECT thread_id FROM negotiation.offer_events WHERE idempotency_key = $1`,
    [idempotencyKey],
  );
  return res?.thread_id ?? null;
}

export async function insertBuyerOfferEventRow(
  tx: DbClient,
  params: {
    threadId: string;
    idempotencyKey: string;
    buyerOfferCents: number;
    estimatedNetCents: number;
    buyerMessage?: string | null | undefined;
  },
): Promise<boolean> {
  const evt = await tx.query(
    `INSERT INTO negotiation.offer_events (
       thread_id, idempotency_key, actor, event_type, amount_cents, estimated_net_cents, buyer_message
     ) VALUES ($1, $2, 'buyer', 'offer_submitted', $3, $4, $5)
     ON CONFLICT (tenant_id, idempotency_key) DO NOTHING`,
    [
      params.threadId,
      params.idempotencyKey,
      params.buyerOfferCents,
      params.estimatedNetCents,
      params.buyerMessage ?? null,
    ],
  );
  return (evt.rowCount ?? 0) > 0;
}

export async function insertSellerOfferEventRow(
  tx: DbClient,
  params: {
    threadId: string;
    idempotencyKey: string;
    actor: string;
    eventType: string;
    amountCents?: number;
    rationale: string;
  },
): Promise<void> {
  await tx.query(
    `INSERT INTO negotiation.offer_events (
       thread_id, idempotency_key, actor, event_type, amount_cents, policy_rationale
     ) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (tenant_id, idempotency_key) DO NOTHING`,
    [
      params.threadId,
      params.idempotencyKey,
      params.actor,
      params.eventType,
      params.amountCents ?? null,
      params.rationale,
    ],
  );
}
