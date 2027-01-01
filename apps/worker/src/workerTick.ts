import { type DbClient, type DbPool, withRoleTx, withTenantTx } from '#generic/db.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import { listUnreconciledCompletedManualTasks, reconcileCompletedManualTask } from '#listings';
import { handleExpiredReservation, listExpiredActiveReservations } from '#negotiation';
import { type AlertLinkConfig, pruneExpiredActionTokens } from '#product/actionTokens.js';
import { DB_ROLES } from '#product/coreTypes.js';
import { drainSyncJobBatch } from './syncJobBatch.js';
import { buildExpiredReservationAlert } from './workerAlerts.js';
import { drainInboundWebhookBatch, drainOutboxEventBatch } from './workerConsumers.js';
import type { WorkerAutomation, WorkerPools, WorkerTickOptions } from './workerTypes.js';

const TICK_BATCH_LIMIT = 20;

export interface WorkerTickSummary {
  manualTasksReconciled: number;
  expiredReservationsAlerted: number;
  syncJobsProcessed: number;
  outboxEventsProcessed?: number;
  webhooksProcessed?: number;
}

export type { WorkerAutomation, WorkerPools, WorkerTickOptions } from './workerTypes.js';

type DispatcherRunner = <T>(fn: (tx: DbClient) => Promise<T>) => Promise<T>;
type TickErrorLogger = (err: unknown, context: string) => void;

interface TickContext {
  pools: WorkerPools;
  runAsDispatcher: DispatcherRunner;
  appRoleOpt?: { role: string } | undefined;
  linkConfig?: AlertLinkConfig | undefined;
  automation?: WorkerAutomation | undefined;
  onError?: TickErrorLogger | undefined;
}

function makeRunDispatcher(pools: WorkerPools): DispatcherRunner {
  return (fn) =>
    pools.useSetLocalRole
      ? withRoleTx(pools.dispatcherPool, DB_ROLES.DISPATCHER, fn)
      : pools.dispatcherPool.transaction(fn);
}

function buildTickContext(
  poolOrPools: DbPool | WorkerPools,
  onError?: TickErrorLogger,
  options?: WorkerTickOptions,
): TickContext {
  const pools: WorkerPools =
    'appPool' in poolOrPools
      ? poolOrPools
      : { appPool: poolOrPools, dispatcherPool: poolOrPools, useSetLocalRole: true };
  return {
    pools,
    appRoleOpt: pools.useSetLocalRole ? { role: DB_ROLES.APP } : undefined,
    linkConfig: options,
    automation: options?.automation,
    onError,
    runAsDispatcher: makeRunDispatcher(pools),
  };
}

/**
 * Thin maintenance tick orchestrator: drains webhooks and outbox events, reconciles tasks,
 * sweeps expired reservations, drains sync jobs and prunes expired action tokens.
 */
export async function runWorkerTick(
  poolOrPools: DbPool | WorkerPools,
  alertSink: AlertSink,
  onError?: TickErrorLogger,
  options?: WorkerTickOptions,
): Promise<WorkerTickSummary> {
  const ctx = buildTickContext(poolOrPools, onError, options);
  const consumerCtx = { ...ctx, alertSink };
  const webhooksProcessed = await drainInboundWebhookBatch(consumerCtx);
  const outboxEventsProcessed = await drainOutboxEventBatch(consumerCtx);
  const manualTasksReconciled = await reconcileManualTaskBatch(ctx);
  const expiredReservationsAlerted = await sweepExpiredReservationBatch(ctx, alertSink);
  const syncJobsProcessed = await drainSyncJobBatch(ctx);
  await ctx.runAsDispatcher((tx) => pruneExpiredActionTokens(tx));
  return {
    manualTasksReconciled,
    expiredReservationsAlerted,
    syncJobsProcessed,
    outboxEventsProcessed,
    webhooksProcessed,
  };
}

async function reconcileManualTaskBatch(ctx: TickContext): Promise<number> {
  const tasks = await ctx.runAsDispatcher((tx) =>
    listUnreconciledCompletedManualTasks(tx, TICK_BATCH_LIMIT),
  );
  let reconciled = 0;
  for (const task of tasks) {
    try {
      await withTenantTx(
        ctx.pools.appPool,
        task.tenant_id,
        async (tx) => {
          if ((await reconcileCompletedManualTask(tx, task.id)).reconciled) reconciled++;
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
