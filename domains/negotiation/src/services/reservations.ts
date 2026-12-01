import { addHours, addMinutes } from 'date-fns';
import type { DbClient } from '#generic/db.js';
import { ConflictError } from '#generic/errors.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import { transitionItemStatus } from '#inventory';
import type { ChannelId } from '#product/coreTypes.js';
import {
  insertActiveReservationRow,
  listExpiredActiveReservations,
  releaseActiveReservationRow,
  stampReservationExpiryAlerted,
  upgradeReservationRow,
} from '../repo/reservationRepo.js';
import type { ReservationKind } from '../types.js';

export { listExpiredActiveReservations };

const DEFAULT_PAYMENT_PENDING_HOURS = 48;
const DEFAULT_LOCAL_HOLD_MINUTES = 120;

export interface AcquireReservationInput {
  itemId: string;
  channel: ChannelId;
  kind: ReservationKind;
  agreedPriceCents: number;
  expiresAt: Date;
  threadId?: string | null;
  buyerLabel?: string | null;
}

/**
 * Atomically acquires the sole `active` 1-of-1 reservation on `item_id`
 * and transitions `inventory.items` `Listed` → `Sale Pending` in the same transaction.
 */
export async function acquireItemReservation(
  tx: DbClient,
  input: AcquireReservationInput,
): Promise<{ reservationId: string }> {
  const reservationId = await insertActiveReservationRow(tx, input);
  const tr = await transitionItemStatus(tx, {
    itemId: input.itemId,
    from: ['Listed'],
    to: 'Sale Pending',
  });
  if (!tr.updated) {
    throw new ConflictError(`ITEM_NOT_LISTED:${tr.currentStatus}`, 'ITEM_NOT_LISTED', {
      itemId: input.itemId,
      currentStatus: tr.currentStatus,
    });
  }
  return { reservationId };
}

/**
 * Releases an `active` reservation and atomically reverts `inventory.items`
 * `Sale Pending` → `Listed` so paused online channels resume.
 */
export async function releaseItemReservation(
  tx: DbClient,
  reservationId: string,
  reason: 'released' | 'expired' = 'released',
): Promise<{ released: boolean; itemId?: string }> {
  const itemId = await releaseActiveReservationRow(tx, reservationId, reason);
  if (!itemId) return { released: false };
  await transitionItemStatus(tx, { itemId, from: ['Sale Pending'], to: 'Listed' });
  return { released: true, itemId };
}

export function upgradeReservationToPaymentPending(
  tx: DbClient,
  reservationId: string,
  ttlHours = DEFAULT_PAYMENT_PENDING_HOURS,
): Promise<boolean> {
  return upgradeReservationRow(tx, reservationId, addHours(new Date(), ttlHours));
}

export async function startLocalPickupReservation(
  tx: DbClient,
  params: {
    itemId: string;
    channel: ChannelId;
    agreedPriceCents: number;
    buyerLabel: string;
    holdMinutes?: number;
  },
): Promise<{ reservationId: string; expiresAt: Date }> {
  const expiresAt = addMinutes(new Date(), params.holdMinutes ?? DEFAULT_LOCAL_HOLD_MINUTES);
  const { reservationId } = await acquireItemReservation(tx, {
    itemId: params.itemId,
    channel: params.channel,
    kind: 'local_pickup',
    agreedPriceCents: params.agreedPriceCents,
    buyerLabel: params.buyerLabel,
    expiresAt,
  });
  return { reservationId, expiresAt };
}

export function releaseLocalPickupReservation(
  tx: DbClient,
  reservationId: string,
  reason: 'released' | 'expired' = 'released',
): Promise<{ released: boolean; itemId?: string }> {
  return releaseItemReservation(tx, reservationId, reason);
}

/**
 * Handles an expired active reservation inside a tenant-pinned transaction:
 * auto-releases crashed `api_accept_inflight` locks, or stamps `expiry_alerted_at`
 * and fires a single high-priority ntfy alert for expired `local_pickup` / `payment_pending` holds.
 */
export async function handleExpiredReservation(
  tx: DbClient,
  reservation: { id: string; kind: ReservationKind },
  alertSink?: AlertSink,
): Promise<'released' | 'alerted' | 'skipped'> {
  if (reservation.kind === 'api_accept_inflight') {
    const res = await releaseItemReservation(tx, reservation.id, 'expired');
    return res.released ? 'released' : 'skipped';
  }
  const stamped = await stampReservationExpiryAlerted(tx, reservation.id);
  if (!stamped) return 'skipped';
  if (alertSink) {
    await trySendAlert(alertSink, {
      title: 'Local pickup / payment reservation expired',
      body: `Reservation ${reservation.id} (${reservation.kind}) passed its hold window. Confirm sale or release to resume online listings.`,
      priority: 'high',
      tags: ['hourglass'],
    });
  }
  return 'alerted';
}
