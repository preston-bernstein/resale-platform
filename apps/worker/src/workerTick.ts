import { type DbClient, type DbPool, withRoleTx, withTenantTx } from '#generic/db.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import {
  claimNextSyncJob,
  failOrRescheduleSyncJob,
  listUnreconciledCompletedManualTasks,
  processClaimedSyncJob,
  reconcileCompletedManualTask,
} from '#listings';
import { handleExpiredReservation, listExpiredActiveReservations } from '#negotiation';
import { DB_ROLES } from '#product/coreTypes.js';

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

async function reconcileManualTaskBatch(
  pools: WorkerPools,
  runAsDispatcher: DispatcherRunner,
  appRoleOpt: { role: string } | undefined,
  onError?: TickErrorLogger,
): Promise<number> {
  const completedTasks = await runAsDispatcher((tx) =>
    listUnreconciledCompletedManualTasks(tx, TICK_BATCH_LIMIT),
  );
  let reconciled = 0;
  for (const task of completedTasks) {
    try {
      await withTenantTx(
        pools.appPool,
        task.tenant_id,
        async (tx) => {
          const res = await reconcileCompletedManualTask(tx, task.id);
          if (res.reconciled) reconciled++;
        },
        appRoleOpt,
      );
    } catch (err) {
      onError?.(err, `manual_task:${task.id}`);
    }
  }
  return reconciled;
}

async function sweepExpiredReservationBatch(
  pools: WorkerPools,
  runAsDispatcher: DispatcherRunner,
  alertSink: AlertSink,
  options: { appRoleOpt?: { role: string }; onError?: TickErrorLogger },
): Promise<number> {
  const expired = await runAsDispatcher((tx) =>
    listExpiredActiveReservations(tx, TICK_BATCH_LIMIT),
  );
  let alerted = 0;
  for (const reservation of expired) {
    try {
      // WHY: Stamp expiry_alerted_at inside DB tx, then send ntfy HTTP alert outside tx so alerts never hold DB locks.
      const outcome = await withTenantTx(
        pools.appPool,
        reservation.tenant_id,
        (tx) => handleExpiredReservation(tx, reservation),
        options.appRoleOpt,
      );
      if (outcome === 'alerted') {
        alerted++;
        await trySendAlert(alertSink, {
          title: 'Local pickup / payment reservation expired',
          body: `Reservation ${reservation.id} (${reservation.kind}) passed its hold window. Confirm sale or release to resume online listings.`,
          priority: 'high',
          tags: ['hourglass'],
        });
      }
    } catch (err) {
      options.onError?.(err, `reservation:${reservation.id}`);
    }
  }
  return alerted;
}

async function drainSyncJobBatch(
  pools: WorkerPools,
  runAsDispatcher: DispatcherRunner,
  appRoleOpt: { role: string } | undefined,
  onError?: TickErrorLogger,
): Promise<number> {
  let processed = 0;
  for (let i = 0; i < TICK_BATCH_LIMIT; i++) {
    const claimed = await runAsDispatcher((tx) => claimNextSyncJob(tx, SYNC_JOB_LEASE_SECONDS));
    if (!claimed) break;
    try {
      await withTenantTx(
        pools.appPool,
        claimed.tenant_id,
        (tx) => processClaimedSyncJob(tx, claimed.id, claimed.channel_listing_id),
        appRoleOpt,
      );
      processed++;
    } catch (err) {
      onError?.(err, `sync_job:${claimed.id}`);
      await withTenantTx(
        pools.appPool,
        claimed.tenant_id,
        (tx) =>
          failOrRescheduleSyncJob(tx, claimed.id, err instanceof Error ? err.message : String(err)),
        appRoleOpt,
      );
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
): Promise<WorkerTickSummary> {
  const pools: WorkerPools =
    'appPool' in poolOrPools
      ? poolOrPools
      : { appPool: poolOrPools, dispatcherPool: poolOrPools, useSetLocalRole: true };
  const appRoleOpt = pools.useSetLocalRole ? { role: DB_ROLES.APP } : undefined;
  const runAsDispatcher: DispatcherRunner = (fn) =>
    pools.useSetLocalRole
      ? withRoleTx(pools.dispatcherPool, DB_ROLES.DISPATCHER, fn)
      : pools.dispatcherPool.transaction(fn);

  const manualTasksReconciled = await reconcileManualTaskBatch(
    pools,
    runAsDispatcher,
    appRoleOpt,
    onError,
  );
  const expiredReservationsAlerted = await sweepExpiredReservationBatch(
    pools,
    runAsDispatcher,
    alertSink,
    { appRoleOpt, onError },
  );
  const syncJobsProcessed = await drainSyncJobBatch(pools, runAsDispatcher, appRoleOpt, onError);

  return { manualTasksReconciled, expiredReservationsAlerted, syncJobsProcessed };
}
