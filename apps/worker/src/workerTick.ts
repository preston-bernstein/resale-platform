import { type DbClient, type DbPool, withRoleTx, withTenantTx } from '#generic/db.js';
import { DomainError } from '#generic/errors.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import {
  claimNextSyncJob,
  failOrRescheduleSyncJob,
  listUnreconciledCompletedManualTasks,
  processClaimedSyncJob,
  reconcileCompletedManualTask,
} from '#listings';
import { handleExpiredReservation, listExpiredActiveReservations } from '#negotiation';
import { type AlertLinkConfig, pruneExpiredActionTokens } from '#product/actionTokens.js';
import { DB_ROLES } from '#product/coreTypes.js';
import { buildExpiredReservationAlert } from './workerAlerts.js';

const TICK_BATCH_LIMIT = 20;
const SYNC_JOB_LEASE_SECONDS = 120;

export interface WorkerTickSummary {
  manualTasksReconciled: number;
  expiredReservationsAlerted: number;
  syncJobsProcessed: number;
}

export interface WorkerPools {
  appPool: DbPool;
  dispatcherPool: DbPool;
  /** When true (e.g. single-connection PGlite tests), uses SET LOCAL ROLE; false in production dual-pool mode. */
  useSetLocalRole?: boolean;
}

type DispatcherRunner = <T>(fn: (tx: DbClient) => Promise<T>) => Promise<T>;
type TickErrorLogger = (err: unknown, context: string) => void;

interface TickContext {
  pools: WorkerPools;
  runAsDispatcher: DispatcherRunner;
  appRoleOpt?: { role: string };
  linkConfig?: AlertLinkConfig;
  onError?: TickErrorLogger;
}

async function reconcileManualTaskBatch(ctx: TickContext): Promise<number> {
  const completedTasks = await ctx.runAsDispatcher((tx) =>
    listUnreconciledCompletedManualTasks(tx, TICK_BATCH_LIMIT),
  );
  let reconciled = 0;
  for (const task of completedTasks) {
    try {
      await withTenantTx(
        ctx.pools.appPool,
        task.tenant_id,
        async (tx) => {
          const res = await reconcileCompletedManualTask(tx, task.id);
          if (res.reconciled) reconciled++;
        },
        ctx.appRoleOpt,
      );
    } catch (err) {
      ctx.onError?.(err, `manual_task:${task.id}`);
    }
  }
  return reconciled;
}

async function sweepExpiredReservationBatch(
  ctx: TickContext,
  alertSink: AlertSink,
): Promise<number> {
  const expired = await ctx.runAsDispatcher((tx) =>
    listExpiredActiveReservations(tx, TICK_BATCH_LIMIT),
  );
  let alerted = 0;
  for (const reservation of expired) {
    try {
      // WHY: Stamp expiry_alerted_at inside DB tx, then send ntfy HTTP alert outside tx so alerts never hold DB locks.
      const outcome = await withTenantTx(
        ctx.pools.appPool,
        reservation.tenant_id,
        (tx) => handleExpiredReservation(tx, reservation),
        ctx.appRoleOpt,
      );
      if (outcome === 'alerted') {
        alerted++;
        await trySendAlert(alertSink, buildExpiredReservationAlert(reservation, ctx.linkConfig));
      }
    } catch (err) {
      ctx.onError?.(err, `reservation:${reservation.id}`);
    }
  }
  return alerted;
}

async function safeRescheduleFailedJob(
  ctx: TickContext,
  claimed: { id: number; tenant_id: string },
  err: unknown,
): Promise<void> {
  const retryable = !(err instanceof DomainError) || err.retryable;
  const msg = err instanceof Error ? err.message : String(err);
  try {
    await withTenantTx(
      ctx.pools.appPool,
      claimed.tenant_id,
      (tx) => failOrRescheduleSyncJob(tx, claimed.id, msg, { retryable }),
      ctx.appRoleOpt,
    );
  } catch (rescheduleErr) {
    ctx.onError?.(rescheduleErr, `sync_job_reschedule:${claimed.id}`);
  }
}

async function drainSyncJobBatch(ctx: TickContext): Promise<number> {
  let processed = 0;
  for (let i = 0; i < TICK_BATCH_LIMIT; i++) {
    const claimed = await ctx.runAsDispatcher((tx) => claimNextSyncJob(tx, SYNC_JOB_LEASE_SECONDS));
    if (!claimed) break;
    try {
      await withTenantTx(
        ctx.pools.appPool,
        claimed.tenant_id,
        (tx) => processClaimedSyncJob(tx, claimed.id, claimed.channel_listing_id),
        ctx.appRoleOpt,
      );
      processed++;
    } catch (err) {
      ctx.onError?.(err, `sync_job:${claimed.id}`);
      await safeRescheduleFailedJob(ctx, claimed, err);
    }
  }
  return processed;
}

/**
 * Thin maintenance tick orchestrator (Prickles A5 — zero raw SQL in `apps/`):
 * 1. Reconciles operator-completed NocoDB `listings.manual_tasks` (per-row error isolated).
 * 2. Sweeps expired `negotiation.reservations` (`api_accept_inflight` first, alerts outside DB tx).
 * 3. Drains up to `TICK_BATCH_LIMIT` runnable `listings.sync_jobs` with failure rescheduling.
 */
export async function runWorkerTick(
  poolOrPools: DbPool | WorkerPools,
  alertSink: AlertSink,
  onError?: TickErrorLogger,
  linkConfig?: AlertLinkConfig,
): Promise<WorkerTickSummary> {
  const pools: WorkerPools =
    'appPool' in poolOrPools
      ? poolOrPools
      : { appPool: poolOrPools, dispatcherPool: poolOrPools, useSetLocalRole: true };
  const ctx: TickContext = {
    pools,
    appRoleOpt: pools.useSetLocalRole ? { role: DB_ROLES.APP } : undefined,
    linkConfig,
    onError,
    runAsDispatcher: (fn) =>
      pools.useSetLocalRole
        ? withRoleTx(pools.dispatcherPool, DB_ROLES.DISPATCHER, fn)
        : pools.dispatcherPool.transaction(fn),
  };

  const manualTasksReconciled = await reconcileManualTaskBatch(ctx);
  const expiredReservationsAlerted = await sweepExpiredReservationBatch(ctx, alertSink);
  const syncJobsProcessed = await drainSyncJobBatch(ctx);
  await ctx.runAsDispatcher((tx) => pruneExpiredActionTokens(tx));
  return { manualTasksReconciled, expiredReservationsAlerted, syncJobsProcessed };
}
