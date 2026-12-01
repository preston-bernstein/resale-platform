import { AsyncTask, SimpleIntervalJob, ToadScheduler } from 'toad-scheduler';
import { z } from 'zod';
import { createPgPool } from '#generic/db.js';
import { isMainModule, parseEnv } from '#generic/env.js';
import { registerGracefulShutdown } from '#generic/http.js';
import { createLogger } from '#generic/logger.js';
import { type AlertSink, NtfyClient } from '#generic/ntfy.js';
import { createOperatorApiApp } from './operatorApi.js';
import { runWorkerTick, type WorkerPools } from './workerTick.js';

export { createOperatorApiApp } from './operatorApi.js';
export { runWorkerTick, type WorkerPools, type WorkerTickSummary } from './workerTick.js';

const DEFAULT_OPERATOR_PORT = 8081;
const DEFAULT_WORKER_POLL_MS = 15_000;
const APP_POOL_MAX = 10;
const DISPATCHER_POOL_MAX = 4;

const workerEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  DISPATCHER_DATABASE_URL: z.string().min(1),
  NTFY_URL: z.string().url().default('http://ntfy:80'),
  NTFY_TOPIC: z.string().min(1).default('resale-alerts'),
  NTFY_TOKEN: z.string().optional(),
  OPERATOR_API_SECRET: z.string().min(1).optional(),
  HOST: z.string().default('127.0.0.1'),
  OPERATOR_PORT: z.coerce.number().int().positive().default(DEFAULT_OPERATOR_PORT),
  WORKER_POLL_MS: z.coerce.number().int().positive().default(DEFAULT_WORKER_POLL_MS),
  LOG_LEVEL: z.string().default('info'),
});

if (isMainModule(import.meta.url)) {
  const env = parseEnv(workerEnvSchema);
  const bootLog = createLogger('resale-worker', { level: env.LOG_LEVEL });
  const appPool = createPgPool({
    connectionString: env.DATABASE_URL,
    applicationName: 'resale-worker',
    max: APP_POOL_MAX,
    onError: (err) => bootLog.error({ err }, 'idle app pool client error'),
  });
  const dispatcherPool = createPgPool({
    connectionString: env.DISPATCHER_DATABASE_URL,
    applicationName: 'resale-dispatcher',
    max: DISPATCHER_POOL_MAX,
    onError: (err) => bootLog.error({ err }, 'idle dispatcher pool client error'),
  });
  const pools: WorkerPools = { appPool, dispatcherPool, useSetLocalRole: false };

  const alertSink: AlertSink = new NtfyClient(env.NTFY_URL, env.NTFY_TOPIC, env.NTFY_TOKEN);
  const app = await createOperatorApiApp(appPool, {
    useSetLocalRole: false,
    logLevel: env.LOG_LEVEL,
    internalProxySecret: env.OPERATOR_API_SECRET,
  });

  await app.listen({ host: env.HOST, port: env.OPERATOR_PORT });

  let inFlightTick: Promise<unknown> | null = null;
  const scheduler = new ToadScheduler();
  const tickTask = new AsyncTask(
    'worker-maintenance-tick',
    async () => {
      inFlightTick = runWorkerTick(pools, alertSink, (err, context) => {
        app.log.error({ err, context }, 'worker tick item failed');
      });
      try {
        await inFlightTick;
      } finally {
        inFlightTick = null;
      }
    },
    (err) => {
      app.log.error({ err }, 'worker tick failed');
    },
  );
  scheduler.addSimpleIntervalJob(
    new SimpleIntervalJob({ milliseconds: env.WORKER_POLL_MS }, tickTask, {
      id: 'worker-maintenance-tick',
      preventOverrun: true,
    }),
  );

  registerGracefulShutdown(async (signal) => {
    app.log.info({ signal }, 'shutting down resale-worker');
    scheduler.stop();
    if (inFlightTick) {
      await inFlightTick.catch(() => {});
    }
    await app.close();
    await Promise.all([appPool.close(), dispatcherPool.close()]);
  });
}
