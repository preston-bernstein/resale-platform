import { Registry } from '@prometheus-io/client';
import { describe, expect, it } from 'vitest';
import { createWorkerMetrics } from './workerMetrics.js';

describe('apps/worker/workerMetrics', () => {
  it('records ok, degraded, and failed worker tick counters and item counts', async () => {
    const registry = new Registry();
    const metrics = createWorkerMetrics(registry);

    metrics.recordTick(
      { manualTasksReconciled: 2, expiredReservationsAlerted: 1, syncJobsProcessed: 3 },
      450,
      0,
    );
    metrics.recordTick(
      { manualTasksReconciled: 0, expiredReservationsAlerted: 0, syncJobsProcessed: 0 },
      120,
      1,
    );
    metrics.recordTickFailure(50);

    const text = await registry.metrics();
    expect(text).toContain('resale_worker_ticks_total{outcome="ok"} 1');
    expect(text).toContain('resale_worker_ticks_total{outcome="degraded"} 1');
    expect(text).toContain('resale_worker_ticks_total{outcome="failed"} 1');
    expect(text).toContain('resale_worker_items_processed_total{kind="manual_task"} 2');
    expect(text).toContain('resale_worker_items_processed_total{kind="expired_reservation"} 1');
    expect(text).toContain('resale_worker_items_processed_total{kind="sync_job"} 3');
    expect(text).toContain('resale_worker_tick_duration_seconds_count 3');
  });
});
