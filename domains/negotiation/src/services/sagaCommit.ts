import type { DbClient } from '#generic/db.js';
import { ConflictError } from '#generic/errors.js';
import type { ChannelId } from '#product/coreTypes.js';
import { lockCompetingOpenThreads } from '../repo/threadRepo.js';
import { updateThreadWithOcc } from './offerEngine.js';
import { upgradeReservationToPaymentPending } from './reservations.js';

const PAYMENT_PENDING_HOLD_HOURS = 48;

export interface SagaCommitInput {
  itemId: string;
  threadId: string;
  expectedVersion: number;
  channel: ChannelId;
  agreedPriceCents: number;
  idempotencyKey: string;
}

async function supersedeCompetingThreads(tx: DbClient, params: SagaCommitInput): Promise<void> {
  const others = await lockCompetingOpenThreads(tx, params.itemId, params.threadId);
  for (const other of others) {
    await updateThreadWithOcc(tx, {
      threadId: other.id,
      expectedVersion: other.version,
      newStatus: 'superseded_by_sale',
      newTurn: 'terminal',
      eventType: 'superseded',
      actor: 'system',
      rationale: `Superseded by accepted offer on ${params.channel}.`,
      idempotencyKey: `supersede:${other.id}:${params.idempotencyKey}`,
    });
  }
}

export async function commitAcceptedSagaTx(
  tx: DbClient,
  params: SagaCommitInput,
  reservationId: string,
): Promise<boolean> {
  const ok = await updateThreadWithOcc(tx, {
    threadId: params.threadId,
    expectedVersion: params.expectedVersion,
    newStatus: 'accepted',
    newTurn: 'terminal',
    eventType: 'accepted',
    actor: 'seller_auto',
    amountCents: params.agreedPriceCents,
    rationale: 'Accepted via Saga Pivot after acquiring 1-of-1 reservation.',
    idempotencyKey: params.idempotencyKey,
  });
  const upgraded = await upgradeReservationToPaymentPending(
    tx,
    reservationId,
    PAYMENT_PENDING_HOLD_HOURS,
  );
  if (!upgraded) {
    throw new ConflictError(
      `Reservation ${reservationId} expired before Saga commit; manual conflict review required`,
      'RESERVATION_EXPIRED',
      { reservationId },
    );
  }
  await supersedeCompetingThreads(tx, params);
  return ok;
}
