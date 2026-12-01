import { AsyncTask, SimpleIntervalJob, ToadScheduler } from 'toad-scheduler';
import { z } from 'zod';
import { createPgPool } from '#generic/db.js';
import { isMainModule, optionalEnv, parseEnv } from '#generic/env.js';
import { registerGracefulShutdown } from '#generic/http.js';
import { createLogger, newRunId } from '#generic/logger.js';
import { type AlertSink, NtfyClient } from '#generic/ntfy.js';
import { createOperatorApiApp } from './operatorApi.js';
import { createWorkerMetrics, type WorkerMetrics } from './workerMetrics.js';
import { runWorkerTick, type WorkerPools, type WorkerTickSummary } from './workerTick.js';

export { createOperatorApiApp } from './operatorApi.js';
export { createWorkerMetrics, type WorkerMetrics } from './workerMetrics.js';
export { runWorkerTick, type WorkerPools, type WorkerTickSummary } from './workerTick.js';

const DEFAULT_OPERATOR_PORT = 8081;
const DEFAULT_WORKER_POLL_MS = 15_000;
const APP_POOL_MAX = 10;
const DISPATCHER_POOL_MAX = 4;

const workerEnvSchema = z.object({
  DATABASE_URL: z.string().trim().min(1),
  DISPATCHER_DATABASE_URL: z.string().trim().min(1),
  NTFY_URL: z.string().url().default('http://ntfy:80'),
  NTFY_TOPIC: z.string().trim().min(1).default('resale-alerts'),
  NTFY_TOKEN: optionalEnv(z.string().trim().min(1)),
  OPERATOR_API_SECRET: optionalEnv(z.string().trim().min(1)),
  HOST: z.string().default('127.0.0.1'),
  OPERATOR_PORT: z.coerce.number().int().positive().default(DEFAULT_OPERATOR_PORT),
  WORKER_POLL_MS: z.coerce.number().int().positive().default(DEFAULT_WORKER_POLL_MS),
  LOG_LEVEL: z.string().default('info'),
  LOG_PRETTY: z.string().optional(),
});

function logTickOutcome(
  log: { info: (o: object, msg: string) => void; debug: (o: object, msg: string) => void },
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
    outcome: stats.errorCount > 0 ? 'degraded' : 'ok',
    error_count: stats.errorCount,
    manual_tasks_reconciled: summary.manualTasksReconciled,
    expired_reservations_alerted: summary.expiredReservationsAlerted,
    sync_jobs_processed: summary.syncJobsProcessed,
  };
  if (worked > 0 || stats.errorCount > 0) {
    log.info(payload, 'worker tick completed');
  } else {
    log.debug(payload, 'worker tick idle');
  }
}

async function executeScheduledTick(params: {
  pools: WorkerPools;
  alertSink: AlertSink;
  metrics?: WorkerMetrics;
  log: {
    info: (o: object, msg: string) => void;
    debug: (o: object, msg: string) => void;
    error: (o: object, msg: string) => void;
  };
}): Promise<void> {
  const runId = newRunId();
  const startedAt = Date.now();
  let errorCount = 0;
  try {
    const summary = await runWorkerTick(params.pools, params.alertSink, (err, context) => {
      errorCount++;
      params.log.error(
        { event: 'worker.tick.item_failed', run_id: runId, context, err },
        'worker tick item failed',
      );
    });
    const durationMs = Date.now() - startedAt;
    params.metrics?.recordTick(summary, durationMs, errorCount);
    logTickOutcome(params.log, runId, summary, { durationMs, errorCount });
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    params.metrics?.recordTickFailure(durationMs);
    params.log.error(
      { event: 'worker.tick.failed', run_id: runId, duration_ms: durationMs, err },
      'worker tick failed',
    );
  }
}

if (isMainModule(import.meta.url)) {
  const env = parseEnv(workerEnvSchema);
  const prettyLogs = env.LOG_PRETTY === 'true';
  const bootLog = createLogger('resale-worker', { level: env.LOG_LEVEL, pretty: prettyLogs });
  const appPool = createPgPool({
    connectionString: env.DATABASE_URL,
    applicationName: 'resale-worker',
    max: APP_POOL_MAX,
    onError: (err) => bootLog.error({ event: 'db.pool.error', err }, 'idle app pool client error'),
  });
  const dispatcherPool = createPgPool({
    connectionString: env.DISPATCHER_DATABASE_URL,
    applicationName: 'resale-dispatcher',
    max: DISPATCHER_POOL_MAX,
    onError: (err) =>
      bootLog.error({ event: 'db.pool.error', err }, 'idle dispatcher pool client error'),
  });
  const pools: WorkerPools = { appPool, dispatcherPool, useSetLocalRole: false };
  const alertSink: AlertSink = new NtfyClient(env.NTFY_URL, env.NTFY_TOPIC, env.NTFY_TOKEN);

  let workerMetrics: WorkerMetrics | undefined;
  const app = await createOperatorApiApp(appPool, {
    useSetLocalRole: false,
    logLevel: env.LOG_LEVEL,
    prettyLogs,
    internalProxySecret: env.OPERATOR_API_SECRET,
    registerMetrics: (registry) => {
      workerMetrics = createWorkerMetrics(registry);
    },
  });

  await app.listen({ host: env.HOST, port: env.OPERATOR_PORT });
  app.log.info(
    { event: 'worker.started', host: env.HOST, port: env.OPERATOR_PORT },
    'resale-worker listening',
  );

  let inFlightTick: Promise<unknown> | null = null;
  const scheduler = new ToadScheduler();
  const tickTask = new AsyncTask('worker-maintenance-tick', async () => {
    inFlightTick = executeScheduledTick({ pools, alertSink, metrics: workerMetrics, log: app.log });
    try {
      await inFlightTick;
    } finally {
      inFlightTick = null;
    }
  });
  scheduler.addSimpleIntervalJob(
    new SimpleIntervalJob({ milliseconds: env.WORKER_POLL_MS }, tickTask, {
      id: 'worker-maintenance-tick',
      preventOverrun: true,
    }),
  );

  registerGracefulShutdown(async (signal) => {
    app.log.info({ event: 'worker.shutdown', signal }, 'shutting down resale-worker');
    scheduler.stop();
    if (inFlightTick) await inFlightTick.catch(() => {});
    await app.close();
    await Promise.all([appPool.close(), dispatcherPool.close()]);
  });
}
