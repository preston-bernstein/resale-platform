import { type DbClient, requireFirstRow } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { ReservationKind } from '../types.js';

const DEFAULT_EXPIRED_RESERVATIONS_LIMIT = 20;

export async function insertActiveReservationRow(
  tx: DbClient,
  input: {
    itemId: string;
    threadId?: string | null;
    channel: ChannelId;
    kind: ReservationKind;
    agreedPriceCents: number;
    buyerLabel?: string | null;
    expiresAt: Date;
  },
): Promise<string> {
  const ins = await tx.query<{ id: string }>(
    `INSERT INTO negotiation.reservations (
       item_id, thread_id, channel, kind, agreed_price_cents, buyer_label, status, expires_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, 'active', $7)
     RETURNING id`,
    [
      input.itemId,
      input.threadId ?? null,
      input.channel,
      input.kind,
      input.agreedPriceCents,
      input.buyerLabel ?? null,
      input.expiresAt.toISOString(),
    ],
  );
  return requireFirstRow(ins.rows, 'insertActiveReservationRow').id;
}

export async function releaseActiveReservationRow(
  tx: DbClient,
  reservationId: string,
  reason: 'released' | 'expired',
): Promise<string | null> {
  const upd = await tx.query<{ item_id: string }>(
    `UPDATE negotiation.reservations
     SET status = $2
     WHERE id = $1 AND status = 'active'
     RETURNING item_id`,
    [reservationId, reason],
  );
  return upd.rows[0]?.item_id ?? null;
}

export async function upgradeReservationRow(
  tx: DbClient,
  reservationId: string,
  expiresAt: Date,
): Promise<boolean> {
  const res = await tx.query(
    `UPDATE negotiation.reservations
     SET kind = 'payment_pending',
         expires_at = $2
     WHERE id = $1 AND status = 'active'`,
    [reservationId, expiresAt.toISOString()],
  );
  return (res.rowCount ?? 0) > 0;
}

/**
 * Dispatcher query: lists expired active reservations that need action, prioritizing
 * crashed `api_accept_inflight` locks first and skipping already-alerted operator holds.
 */
export async function listExpiredActiveReservations(
  tx: DbClient,
  limit = DEFAULT_EXPIRED_RESERVATIONS_LIMIT,
): Promise<Array<{ id: string; tenant_id: string; kind: ReservationKind }>> {
  const res = await tx.query<{ id: string; tenant_id: string; kind: ReservationKind }>(
    `SELECT id, tenant_id, kind FROM negotiation.reservations
     WHERE status = 'active'
       AND expires_at < now()
       AND (kind = 'api_accept_inflight' OR expiry_alerted_at IS NULL)
     ORDER BY (CASE WHEN kind = 'api_accept_inflight' THEN 0 ELSE 1 END) ASC, expires_at ASC
     LIMIT $1`,
    [limit],
  );
  return res.rows;
}

export async function stampReservationExpiryAlerted(
  tx: DbClient,
  reservationId: string,
): Promise<boolean> {
  const res = await tx.query(
    `UPDATE negotiation.reservations
     SET expiry_alerted_at = now()
     WHERE id = $1 AND status = 'active' AND expiry_alerted_at IS NULL`,
    [reservationId],
  );
  return (res.rowCount ?? 0) > 0;
}
