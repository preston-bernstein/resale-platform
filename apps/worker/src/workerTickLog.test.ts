import { describe, expect, it } from 'vitest';
import type { WorkerTickSummary } from './workerTick.js';
import { logTickOutcome } from './workerTickLog.js';

const IDLE = { manualTasksReconciled: 0, expiredReservationsAlerted: 0, syncJobsProcessed: 0 };

function closingLines(summary: WorkerTickSummary): object[] {
  const lines: object[] = [];
  const log = { info: (fields: object) => void lines.push(fields) };
  logTickOutcome(log, 'run-1', summary, { durationMs: 5, errorCount: 0 });
  return lines;
}

describe('apps/worker/workerTickLog closing line', () => {
  it('logs an idle tick at info with a zero item count', () => {
    expect(closingLines(IDLE)).toMatchObject([
      { event: 'worker.tick.completed', outcome: 'ok', items_processed: 0 },
    ]);
  });

  it('counts webhooks and outbox events as processed items', () => {
    const summary = { ...IDLE, outboxEventsProcessed: 2, webhooksProcessed: 3 };
    expect(closingLines(summary)).toMatchObject([{ items_processed: 5 }]);
  });
});
