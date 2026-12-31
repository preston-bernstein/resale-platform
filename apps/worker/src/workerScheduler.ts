import { AsyncTask, SimpleIntervalJob, ToadScheduler } from 'toad-scheduler';
import { newRunId } from '#generic/logger.js';
import type { AlertSink } from '#generic/ntfy.js';
import type { AlertLinkConfig } from '#product/actionTokens.js';
import type { WorkerMetrics } from './workerMetrics.js';
import { runWorkerTick, type WorkerPools, type WorkerTickSummary } from './workerTick.js';

interface TickLogger {
  info: (o: object, msg: string) => void;
  debug: (o: object, msg: string) => void;
  error: (o: object, msg: string) => void;
}

export interface ScheduledTickParams {
  pools: WorkerPools;
  alertSink: AlertSink;
  linkConfig?: AlertLinkConfig;
  metrics?: WorkerMetrics | undefined;
  log: TickLogger;
}

export function startWorkerScheduler(
  pollMs: number,
  params: ScheduledTickParams,
): { stop: () => Promise<void> } {
  let inFlightTick: Promise<unknown> | null = null;
  const scheduler = new ToadScheduler();
  const tickTask = new AsyncTask('worker-maintenance-tick', async () => {
    inFlightTick = executeScheduledTick(params);
    try {
      await inFlightTick;
    } finally {
      inFlightTick = null;
    }
  });
  scheduler.addSimpleIntervalJob(
    new SimpleIntervalJob({ milliseconds: pollMs }, tickTask, {
      id: 'worker-maintenance-tick',
      preventOverrun: true,
    }),
  );
  return {
    stop: async () => {
      scheduler.stop();
      if (inFlightTick)
        await inFlightTick.catch(() => {
          // WHY: stop only waits for the last tick; a failed tick must not fail shutdown.
        });
    },
  };
}

function logTickOutcome(
  log: TickLogger,
  runId: string,
  summary: WorkerTickSummary,
  stats: { durationMs: number; errorCount: number },
): void {
  const worked =
    summary.manualTasksReconciled + summary.expiredReservationsAlerted + summary.syncJobsProcessed;
  const payload = {
    event: 'worker.tick.completed',
    run_id: runId,
    duration_ms: stats.durationMs,
    // WHY: the log uses the shared vocabulary; the metric label stays `degraded`.
    ...(stats.errorCount > 0
      ? {
          outcome: 'partial',
          err_type: 'TickItemFailed',
          err_msg: `${stats.errorCount} tick item(s) failed`,
        }
      : { outcome: 'ok' }),
    items_processed: worked,
    error_count: stats.errorCount,
    manual_tasks_reconciled: summary.manualTasksReconciled,
    expired_reservations_alerted: summary.expiredReservationsAlerted,
    sync_jobs_processed: summary.syncJobsProcessed,
  };
  if (worked > 0 || stats.errorCount > 0) log.info(payload, 'worker tick completed');
  else log.debug(payload, 'worker tick idle');
}

async function executeScheduledTick(params: ScheduledTickParams): Promise<void> {
  const runId = newRunId();
  const startedAt = Date.now();
  let errorCount = 0;
  try {
    const onErr = (err: unknown, context: string) => {
      errorCount++;
      params.log.error(
        { event: 'worker.tick.item_failed', run_id: runId, context, err },
        'worker tick item failed',
      );
    };
    const summary = await runWorkerTick(params.pools, params.alertSink, onErr, params.linkConfig);
    const durationMs = Date.now() - startedAt;
    params.metrics?.recordTick(summary, durationMs, errorCount);
    logTickOutcome(params.log, runId, summary, { durationMs, errorCount });
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    params.metrics?.recordTickFailure(durationMs);
    params.log.error(
      {
        event: 'worker.tick.failed',
        run_id: runId,
        outcome: 'failed',
        duration_ms: durationMs,
        err,
      },
      'worker tick failed',
    );
  }
}
