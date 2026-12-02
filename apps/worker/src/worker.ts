import { z } from 'zod';
import { createPgPool } from '#generic/db.js';
import { isMainModule, optionalEnv, parseEnv } from '#generic/env.js';
import { registerGracefulShutdown } from '#generic/http.js';
import { createLogger } from '#generic/logger.js';
import { type AlertSink, NtfyClient } from '#generic/ntfy.js';
import { LocalFilesystemMediaStorage } from '#inventory';
import type { AlertLinkConfig } from '#product/actionTokens.js';
import { createOperatorApiApp } from './operatorApi.js';
import { createWorkerMetrics, type WorkerMetrics } from './workerMetrics.js';
import { startWorkerScheduler } from './workerScheduler.js';
import { loadActionTokenSecret, loadMasterKeyRing } from './workerSecrets.js';
import type { WorkerPools } from './workerTick.js';

export { createOperatorApiApp, type OperatorApiOptions } from './operatorApi.js';
export { createWorkerMetrics, type WorkerMetrics } from './workerMetrics.js';
export { runWorkerTick, type WorkerPools, type WorkerTickSummary } from './workerTick.js';

const DEFAULT_OPERATOR_PORT = 8081;
const DEFAULT_WORKER_POLL_MS = 15_000;
const APP_POOL_MAX = 10;
const DISPATCHER_POOL_MAX = 4;
const MIN_ACTION_SECRET_LEN = 16;

const workerEnvSchema = z.object({
  DATABASE_URL: z.string().trim().min(1),
  DISPATCHER_DATABASE_URL: z.string().trim().min(1),
  NTFY_URL: z.string().url().default('http://ntfy:80'),
  NTFY_TOPIC: z.string().trim().min(1).default('resale-alerts'),
  NTFY_TOKEN: optionalEnv(z.string().trim().min(1)),
  NTFY_ACTION_SECRET: optionalEnv(z.string().trim().min(MIN_ACTION_SECRET_LEN)),
  APP_PUBLIC_URL: optionalEnv(z.string().url()),
  MEDIA_ROOT: z.string().trim().min(1).default('/data/media'),
  MASTER_KEY_FILE: optionalEnv(z.string().trim().min(1)),
  OPERATOR_API_SECRET: optionalEnv(z.string().trim().min(1)),
  HOST: z.string().default('127.0.0.1'),
  OPERATOR_PORT: z.coerce.number().int().positive().default(DEFAULT_OPERATOR_PORT),
  WORKER_POLL_MS: z.coerce.number().int().positive().default(DEFAULT_WORKER_POLL_MS),
  LOG_LEVEL: z.string().default('info'),
  LOG_PRETTY: z.string().optional(),
});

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
  const keyRing = await loadMasterKeyRing({
    masterKeyFile: env.MASTER_KEY_FILE,
    onUnreadable: (code) =>
      bootLog.warn(
        { event: 'worker.master_key.unreadable', code },
        'MASTER_KEY_FILE unreadable; encrypted Tier-1 marketplace credential storage disabled',
      ),
  });
  const actionTokenSecret = await loadActionTokenSecret({
    explicitSecret: env.NTFY_ACTION_SECRET,
    masterKeyFile: env.MASTER_KEY_FILE,
    onUnreadable: (code) =>
      bootLog.warn(
        { event: 'worker.action_secret.unreadable', code },
        'MASTER_KEY_FILE unreadable (chown to container UID 1000 or set NTFY_ACTION_SECRET); 1-tap signed ntfy actions disabled',
      ),
  });
  const linkConfig: AlertLinkConfig = { appPublicUrl: env.APP_PUBLIC_URL, actionTokenSecret };

  let workerMetrics: WorkerMetrics | undefined;
  const mediaStorage = new LocalFilesystemMediaStorage(env.MEDIA_ROOT);
  const app = await createOperatorApiApp(appPool, {
    useSetLocalRole: false,
    logLevel: env.LOG_LEVEL,
    prettyLogs,
    internalProxySecret: env.OPERATOR_API_SECRET,
    actionTokenSecret,
    alertSink,
    ntfyTopic: env.NTFY_TOPIC,
    appPublicUrl: env.APP_PUBLIC_URL,
    keyRing,
    mediaStorage,
    registerMetrics: (registry) => {
      workerMetrics = createWorkerMetrics(registry);
    },
  });

  await app.listen({ host: env.HOST, port: env.OPERATOR_PORT });
  app.log.info(
    { event: 'worker.started', host: env.HOST, port: env.OPERATOR_PORT },
    'resale-worker listening',
  );

  const scheduler = startWorkerScheduler(env.WORKER_POLL_MS, {
    pools,
    alertSink,
    linkConfig,
    metrics: workerMetrics,
    log: app.log,
  });

  registerGracefulShutdown(async (signal) => {
    app.log.info({ event: 'worker.shutdown', signal }, 'shutting down resale-worker');
    await scheduler.stop();
    await app.close();
    await Promise.all([appPool.close(), dispatcherPool.close()]);
  });
}
