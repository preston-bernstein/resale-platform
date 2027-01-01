import type { DbClient } from '#generic/db.js';
import { NotFoundError, PreconditionError } from '#generic/errors.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import { evaluateLocalChatMessage, type LocalChatDecision } from '../core/localChatPolicy.js';
import { findLocalChatItemRow, type LocalChatItemRow } from '../repo/localChatRepo.js';
import { ingestInboundOffer, updateThreadWithOcc } from './offerEngine.js';
import { startLocalPickupReservation } from './reservations.js';

export interface LocalChatEvalParams {
  itemId: string;
  message: string;
  roundCount?: number | undefined;
  maxCounterRounds?: number | undefined;
  conditionLabel?: string | undefined;
}

export interface LocalChatEvaluation {
  item: LocalChatItemRow;
  decision: LocalChatDecision;
}

export async function evaluateLocalChatForItem(
  tx: DbClient,
  params: LocalChatEvalParams,
): Promise<LocalChatEvaluation> {
  const item = await findLocalChatItemRow(tx, params.itemId);
  if (!item) throw new NotFoundError('Item', params.itemId);
  if (item.listing_price_cents === null) {
    throw new PreconditionError('Item has no listing price for local chat replies', 'NO_PRICE');
  }
  const decision = evaluateLocalChatMessage({
    message: params.message,
    askCents: item.listing_price_cents,
    floorCents: item.floor_price_cents ?? 0,
    autoAcceptCents: item.auto_accept_price_cents,
    roundCount: params.roundCount,
    maxCounterRounds: params.maxCounterRounds,
    conditionLabel: params.conditionLabel,
  });
  return { item, decision };
}

export interface LocalChatOutcomeParams {
  itemId: string;
  channel: ChannelId;
  channelListingId: string;
  externalThreadId: string;
  externalMessageId: string;
  buyerHandle: string;
  message: string;
  decision: LocalChatDecision;
}

interface ThreadTarget {
  status: 'open' | 'awaiting_review' | 'accepted' | 'declined' | 'expired' | 'superseded_by_sale';
  turn: 'seller' | 'buyer' | 'terminal';
  eventType: 'counter_sent' | 'accepted' | 'declined';
}

function threadTarget(action: LocalChatDecision['action']): ThreadTarget | null {
  if (action === 'accept') return { status: 'accepted', turn: 'terminal', eventType: 'accepted' };
  if (action === 'counter') return { status: 'open', turn: 'buyer', eventType: 'counter_sent' };
  if (action === 'decline') {
    return { status: 'declined', turn: 'terminal', eventType: 'declined' };
  }
  return null;
}

function ingestChatOffer(tx: DbClient, params: LocalChatOutcomeParams, offerCents: number) {
  return ingestInboundOffer(tx, {
    itemId: params.itemId,
    channelListingId: params.channelListingId,
    channel: params.channel,
    externalThreadId: params.externalThreadId,
    buyerHandle: params.buyerHandle,
    bindingMode: CHANNEL_CATALOG[params.channel].bindingMode,
    buyerOfferCents: offerCents,
    estimatedNetCents: offerCents,
    buyerMessage: params.message,
    idempotencyKey: `local-chat:${params.channel}:${params.externalMessageId}`,
  });
}

async function reserveIfAccepted(
  tx: DbClient,
  params: LocalChatOutcomeParams,
  offerCents: number,
): Promise<string | undefined> {
  if (params.decision.action !== 'accept') return undefined;
  const reservation = await startLocalPickupReservation(tx, {
    itemId: params.itemId,
    channel: params.channel,
    agreedPriceCents: offerCents,
    buyerLabel: params.buyerHandle,
  });
  return reservation.reservationId;
}

export async function recordLocalChatOutcome(
  tx: DbClient,
  params: LocalChatOutcomeParams,
): Promise<{ threadId?: string; reservationId?: string }> {
  const offerCents = params.decision.offerCents;
  if (offerCents === undefined) return {};
  const ingested = await ingestChatOffer(tx, params, offerCents);
  if (ingested.duplicate) return { threadId: ingested.threadId };
  const reservationId = await reserveIfAccepted(tx, params, offerCents);
  const target = threadTarget(params.decision.action);
  if (target) {
    await updateThreadWithOcc(tx, {
      threadId: ingested.threadId,
      expectedVersion: ingested.version,
      newStatus: target.status,
      newTurn: target.turn,
      ...(params.decision.counterCents === undefined
        ? {}
        : { sellerCounterCents: params.decision.counterCents }),
      eventType: target.eventType,
      actor: 'seller_auto',
      amountCents: offerCents,
      rationale: params.decision.rationale,
      idempotencyKey: `local-chat-reply:${params.channel}:${params.externalMessageId}`,
    });
  }
  return { threadId: ingested.threadId, ...(reservationId ? { reservationId } : {}) };
}
