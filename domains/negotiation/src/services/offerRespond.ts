import crypto from 'node:crypto';
import type { DbClient } from '#generic/db.js';
import { ConflictError, NotFoundError, ValidationError } from '#generic/errors.js';
import { isNullish } from '#generic/nullish.js';
import { findOfferThreadDetailRow, type OfferThreadListRow } from '../repo/operatorOfferRepo.js';
import { updateThreadWithOcc } from './offerEngine.js';
import { startLocalPickupReservation } from './reservations.js';

export interface RespondOfferInput {
  threadId: string;
  expectedVersion: number;
  decision: 'accept' | 'counter' | 'decline';
  counterCents?: number | undefined;
  rationale?: string | undefined;
}

async function applyCounterOffer(
  tx: DbClient,
  thread: OfferThreadListRow,
  input: RespondOfferInput,
  idempotencyKey: string,
): Promise<{ updated: boolean }> {
  const floor = thread.floor_price_cents ?? 0;
  if (isNullish(input.counterCents) || input.counterCents < floor) {
    throw new ValidationError(`Counter price must be at least floor (${floor} cents)`);
  }
  const updated = await updateThreadWithOcc(tx, {
    threadId: thread.id,
    expectedVersion: input.expectedVersion,
    newStatus: 'open',
    newTurn: 'buyer',
    sellerCounterCents: input.counterCents,
    eventType: 'counter_sent',
    actor: 'seller_manual',
    amountCents: input.counterCents,
    rationale: input.rationale ?? 'Manual seller counter',
    idempotencyKey,
  });
  return { updated };
}

async function applyAcceptOffer(
  tx: DbClient,
  thread: OfferThreadListRow,
  input: RespondOfferInput,
  idempotencyKey: string,
): Promise<{ updated: boolean; reservationId: string }> {
  const agreedCents = thread.latest_buyer_offer_cents ?? thread.listing_price_cents ?? 0;
  const reservation = await startLocalPickupReservation(tx, {
    itemId: thread.item_id,
    channel: thread.channel,
    agreedPriceCents: agreedCents,
    buyerLabel: thread.buyer_handle,
  });
  const updated = await updateThreadWithOcc(tx, {
    threadId: thread.id,
    expectedVersion: input.expectedVersion,
    newStatus: 'accepted',
    newTurn: 'terminal',
    eventType: 'accepted',
    actor: 'seller_manual',
    amountCents: agreedCents,
    rationale: input.rationale ?? 'Manual seller accept with 1-of-1 hold',
    idempotencyKey,
  });
  return { updated, reservationId: reservation.reservationId };
}

function dispatchOfferDecision(
  tx: DbClient,
  thread: OfferThreadListRow,
  input: RespondOfferInput,
  key: string,
): Promise<{ updated: boolean; reservationId?: string }> {
  if (input.decision === 'counter') return applyCounterOffer(tx, thread, input, key);
  if (input.decision === 'accept') return applyAcceptOffer(tx, thread, input, key);
  return updateThreadWithOcc(tx, {
    threadId: thread.id,
    expectedVersion: input.expectedVersion,
    newStatus: 'declined',
    newTurn: 'terminal',
    eventType: 'declined',
    actor: 'seller_manual',
    rationale: input.rationale ?? 'Manual seller decline',
    idempotencyKey: key,
  }).then((updated) => ({ updated }));
}

/**
 * Applies an operator Accept / Counter / Decline decision with OCC version checking
 * and 1-of-1 reservation mutex protection on Accept.
 */
export async function respondToOfferThread(
  tx: DbClient,
  input: RespondOfferInput,
): Promise<{ threadId: string; decision: string; reservationId?: string }> {
  const thread = await findOfferThreadDetailRow(tx, input.threadId);
  if (!thread) throw new NotFoundError('OfferThread', input.threadId, 'THREAD_NOT_FOUND');
  const key = `manual:${input.threadId}:v${input.expectedVersion}:${crypto.randomUUID()}`;
  const outcome = await dispatchOfferDecision(tx, thread, input, key);
  if (!outcome.updated) {
    throw new ConflictError(
      'Offer thread was updated concurrently; reload and retry',
      'OCC_CONFLICT',
    );
  }
  return {
    threadId: thread.id,
    decision: input.decision,
    ...(outcome.reservationId ? { reservationId: outcome.reservationId } : {}),
  };
}
