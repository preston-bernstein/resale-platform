import type { WorkerTickSummary } from './workerTick.js';

/** One closing line for every tick, idle ones included, so a silent worker is visible. */
export function logTickOutcome(
  log: { info: (o: object, msg: string) => void },
  runId: string,
  summary: WorkerTickSummary,
  stats: { durationMs: number; errorCount: number },
): void {
  const worked =
    summary.manualTasksReconciled +
    summary.expiredReservationsAlerted +
    summary.syncJobsProcessed +
    (summary.outboxEventsProcessed ?? 0) +
    (summary.webhooksProcessed ?? 0);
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
  log.info(payload, 'worker tick completed');
}
