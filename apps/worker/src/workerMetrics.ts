import { Counter, Histogram, type Registry } from '@prometheus-io/client';
import type { WorkerTickSummary } from './workerTick.js';

const MS_PER_SECOND = 1000;

export interface WorkerMetrics {
  recordTick: (summary: WorkerTickSummary, durationMs: number, errorCount: number) => void;
  recordTickFailure: (durationMs: number) => void;
}

function recordProcessedItems(itemsTotal: Counter<'kind'>, summary: WorkerTickSummary): void {
  if (summary.manualTasksReconciled > 0) {
    itemsTotal.inc({ kind: 'manual_task' }, summary.manualTasksReconciled);
  }
  if (summary.expiredReservationsAlerted > 0) {
    itemsTotal.inc({ kind: 'expired_reservation' }, summary.expiredReservationsAlerted);
  }
  if (summary.syncJobsProcessed > 0) {
    itemsTotal.inc({ kind: 'sync_job' }, summary.syncJobsProcessed);
  }
}

/**
 * Registers low-cardinality worker tick and domain item counters onto the shared Prometheus registry.
 */
export function createWorkerMetrics(registry: Registry): WorkerMetrics {
  const ticksTotal = new Counter({
    name: 'resale_worker_ticks_total',
    help: 'Total worker maintenance ticks by outcome',
    labelNames: ['outcome'] as const,
    registers: [registry],
  });
  const tickDurationSec = new Histogram({
    name: 'resale_worker_tick_duration_seconds',
    help: 'Worker maintenance tick duration in seconds',
    registers: [registry],
  });
  const itemsTotal = new Counter({
    name: 'resale_worker_items_processed_total',
    help: 'Total maintenance items processed by category',
    labelNames: ['kind'] as const,
    registers: [registry],
  });

  return {
    recordTick(summary, durationMs, errorCount) {
      ticksTotal.inc({ outcome: errorCount > 0 ? 'degraded' : 'ok' });
      tickDurationSec.observe(durationMs / MS_PER_SECOND);
      recordProcessedItems(itemsTotal, summary);
    },
    recordTickFailure(durationMs) {
      ticksTotal.inc({ outcome: 'failed' });
      tickDurationSec.observe(durationMs / MS_PER_SECOND);
    },
  };
}
