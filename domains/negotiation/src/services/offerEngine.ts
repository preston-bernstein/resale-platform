import type { DbClient } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { assertNonNegativeCents } from '#generic/money/money.js';
import type { AlertSink } from '#generic/ntfy.js';
import type { AlertLinkBuilder } from '#product/actionTokens.js';
import type { ChannelId } from '#product/coreTypes.js';
import {
  findOfferEventThreadId,
  findThreadSummaryByExternal,
  findThreadSummaryById,
  insertBuyerOfferEventRow,
  insertSellerOfferEventRow,
  type ThreadSummaryRow,
  updateThreadOccRow,
  upsertOpenThreadRow,
} from '../repo/threadRepo.js';
import type { BindingMode } from '../types.js';
import { countAndNotifyCompetingChannels } from './offerAlerts.js';

export interface IngestOfferInput {
  itemId: string;
  channelListingId: string;
  channel: ChannelId;
  externalThreadId: string;
  buyerHandle: string;
  bindingMode: BindingMode;
  buyerOfferCents: number;
  estimatedNetCents: number;
  buyerMessage?: string | null;
  expiresAt?: Date | null;
  idempotencyKey: string;
}

export interface IngestedOfferResult {
  threadId: string;
  version: number;
  roundCount: number;
  duplicate: boolean;
  competingOpenChannels: number;
}

/**
 * Idempotently ingests an inbound offer into `negotiation.threads` (bumping OCC `version`)
 * and appends an immutable row to `negotiation.offer_events`.
 */
export async function ingestInboundOffer(
  tx: DbClient,
  input: IngestOfferInput,
  alertSink?: AlertSink,
  alertLinks?: AlertLinkBuilder,
): Promise<IngestedOfferResult> {
  validateInboundOfferInput(input);
  const existingThreadId = await findOfferEventThreadId(tx, input.idempotencyKey);
  if (existingThreadId) return toDuplicateResult(await findThreadSummaryById(tx, existingThreadId));

  const row = await insertNewOfferRow(tx, input);
  if (!row) {
    return toDuplicateResult(
      await findThreadSummaryByExternal(tx, input.channel, input.externalThreadId),
    );
  }
  const competingOpenChannels = await countAndNotifyCompetingChannels(
    tx,
    input.itemId,
    alertSink,
    alertLinks,
  );
  return {
    threadId: row.id,
    version: row.version,
    roundCount: row.round_count,
    duplicate: false,
    competingOpenChannels,
  };
}

export interface UpdateThreadOccInput {
  threadId: string;
  expectedVersion: number;
  newStatus:
    | 'open'
    | 'awaiting_review'
    | 'accepted'
    | 'declined'
    | 'expired'
    | 'superseded_by_sale';
  newTurn: 'seller' | 'buyer' | 'terminal';
  sellerCounterCents?: number;
  eventType: 'counter_sent' | 'accepted' | 'declined' | 'superseded';
  actor: 'seller_auto' | 'seller_manual' | 'system';
  amountCents?: number;
  rationale: string;
  idempotencyKey: string;
}

export async function updateThreadWithOcc(
  tx: DbClient,
  params: UpdateThreadOccInput,
): Promise<boolean> {
  const updated = await updateThreadOccRow(tx, params);
  if (!updated) return false;
  await insertSellerOfferEventRow(tx, params);
  return true;
}

function toDuplicateResult(thread: ThreadSummaryRow): IngestedOfferResult {
  return {
    threadId: thread.id,
    version: thread.version,
    roundCount: thread.round_count,
    duplicate: true,
    competingOpenChannels: 0,
  };
}

function validateInboundOfferInput(input: IngestOfferInput): void {
  if (input.idempotencyKey.trim().length === 0 || input.externalThreadId.trim().length === 0) {
    throw new ValidationError('idempotencyKey and externalThreadId must be non-empty');
  }
  assertNonNegativeCents(input.buyerOfferCents, 'buyerOfferCents');
  if (input.expiresAt && Number.isNaN(input.expiresAt.getTime())) {
    throw new ValidationError('expiresAt must be a valid Date');
  }
}

async function insertNewOfferRow(
  tx: DbClient,
  input: IngestOfferInput,
): Promise<ThreadSummaryRow | null> {
  const row = await upsertOpenThreadRow(tx, input);
  if (!row) return null;
  const inserted = await insertBuyerOfferEventRow(tx, {
    threadId: row.id,
    idempotencyKey: input.idempotencyKey,
    buyerOfferCents: input.buyerOfferCents,
    estimatedNetCents: input.estimatedNetCents,
    buyerMessage: input.buyerMessage,
  });
  return inserted ? row : null;
}
