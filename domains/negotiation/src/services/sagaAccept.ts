import { addSeconds } from 'date-fns';
import {
  type DbClient,
  type DbPool,
  isPgErrorCode,
  PG_ERROR_CODES,
  withTenantTx,
} from '#generic/db.js';
import { ConflictError, DomainError, PreconditionError } from '#generic/errors.js';
import { assertNonNegativeCents } from '#generic/money.js';
import { type ChannelId, DB_ROLES } from '#product/coreTypes.js';
import { scrubSecrets } from '#product/scrub.js';
import { lockThreadForSaga } from '../repo/threadRepo.js';
import type { BindingMode } from '../types.js';
import { acquireItemReservation, releaseItemReservation } from './reservations.js';
import { commitAcceptedSagaTx } from './sagaCommit.js';

const SAGA_INFLIGHT_HOLD_SECONDS = 60;
const APP_TX_OPTIONS = { role: DB_ROLES.APP } as const;

export interface SagaAcceptResult {
  outcome:
    | 'accepted'
    | 'blocked_already_reserved'
    | 'compensated_external_failure'
    | 'occ_conflict';
  reservationId?: string;
  error?: string;
}

export interface SagaAcceptParams {
  pool: DbPool;
  tenantId: string;
  itemId: string;
  threadId: string;
  expectedVersion: number;
  channel: ChannelId;
  agreedPriceCents: number;
  bindingMode: BindingMode;
  idempotencyKey: string;
  externalAcceptFn: () => Promise<void>;
}

async function acquireSagaReservationTx(tx: DbClient, params: SagaAcceptParams) {
  const row = await lockThreadForSaga(tx, params.threadId);
  if (
    !row ||
    row.version !== params.expectedVersion ||
    (row.status !== 'open' && row.status !== 'awaiting_review')
  ) {
    throw new ConflictError('Negotiation thread version conflict', 'OCC_CONFLICT', {
      threadId: params.threadId,
    });
  }
  return acquireItemReservation(tx, {
    itemId: params.itemId,
    threadId: params.threadId,
    channel: params.channel,
    kind: 'api_accept_inflight',
    agreedPriceCents: params.agreedPriceCents,
    expiresAt: addSeconds(new Date(), SAGA_INFLIGHT_HOLD_SECONDS),
  });
}

function classifyPhase1Failure(err: unknown): SagaAcceptResult | null {
  if (err instanceof DomainError && err.code === 'OCC_CONFLICT') {
    return { outcome: 'occ_conflict' };
  }
  if (
    isPgErrorCode(err, PG_ERROR_CODES.UNIQUE_VIOLATION) ||
    (err instanceof DomainError && err.code === 'ITEM_NOT_LISTED')
  ) {
    return { outcome: 'blocked_already_reserved' };
  }
  return null;
}

async function runExternalAcceptOrCompensate(
  params: SagaAcceptParams,
  reservationId: string,
): Promise<SagaAcceptResult | null> {
  try {
    await params.externalAcceptFn();
    return null;
  } catch (err) {
    await withTenantTx(
      params.pool,
      params.tenantId,
      (tx) => releaseItemReservation(tx, reservationId, 'released'),
      APP_TX_OPTIONS,
    );
    return {
      outcome: 'compensated_external_failure',
      reservationId,
      error: scrubSecrets(err instanceof Error ? err.message : String(err)),
    };
  }
}

/**
 * Executes the 3-step Saga Pivot protocol for accepting a binding Level 1 API offer on a 1-of-1 item.
 */
export async function executeSagaAcceptOffer(params: SagaAcceptParams): Promise<SagaAcceptResult> {
  assertNonNegativeCents(params.agreedPriceCents, 'agreedPriceCents');
  if (params.bindingMode === 'non_binding') {
    throw new PreconditionError(
      `Cannot execute binding Saga accept reservation on non_binding channel ${params.channel}`,
      'NON_BINDING_CHANNEL',
      { channel: params.channel },
    );
  }
  let reservationId: string;
  try {
    reservationId = (
      await withTenantTx(
        params.pool,
        params.tenantId,
        (tx) => acquireSagaReservationTx(tx, params),
        APP_TX_OPTIONS,
      )
    ).reservationId;
  } catch (err) {
    const handled = classifyPhase1Failure(err);
    if (handled) return handled;
    throw err;
  }
  const compensated = await runExternalAcceptOrCompensate(params, reservationId);
  if (compensated) return compensated;
  const committed = await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) => commitAcceptedSagaTx(tx, params, reservationId),
    APP_TX_OPTIONS,
  );
  return { outcome: committed ? 'accepted' : 'occ_conflict', reservationId };
}
