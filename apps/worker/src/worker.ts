import { createPgPool } from '#generic/db.js';
import { isMainModule, parseEnv } from '#generic/env.js';
import { registerGracefulShutdown } from '#generic/http/http.js';
import { createLogger } from '#generic/logging/logger.js';
import { type AlertSink, NtfyClient } from '#generic/ntfy.js';
import { LocalFilesystemMediaStorage } from '#inventory';
import type { AlertLinkConfig } from '#product/actionTokens.js';
import { MARKETPLACE_SECRET_PATTERNS } from '#product/scrub.js';
import { withAlertFailureLog } from './alertFailureLog.js';
import { createOperatorApiApp } from './operatorApi.js';
import { buildAutomationSettings, workerEnvSchema } from './workerEnv.js';
import { createWorkerMetrics, type WorkerMetrics } from './workerMetrics.js';
import { startWorkerScheduler } from './workerScheduler.js';
import { loadActionTokenSecret, loadMasterKeyRing } from './workerSecrets.js';
import type { WorkerPools } from './workerTick.js';

export { createOperatorApiApp, type OperatorApiOptions } from './operatorApi.js';
export { createWorkerMetrics, type WorkerMetrics } from './workerMetrics.js';
export { runWorkerTick, type WorkerPools, type WorkerTickSummary } from './workerTick.js';

const APP_POOL_MAX = 10;
const DISPATCHER_POOL_MAX = 4;

if (isMainModule(import.meta.url)) {
  const env = parseEnv(workerEnvSchema);
  const prettyLogs = env.LOG_PRETTY === 'true';
  const bootLog = createLogger('resale-worker', {
    level: env.LOG_LEVEL,
    pretty: prettyLogs,
    runId: env.RUN_ID,
    extraPatterns: MARKETPLACE_SECRET_PATTERNS,
  });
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
  const alertSink: AlertSink = withAlertFailureLog(
    new NtfyClient(env.NTFY_URL, env.NTFY_TOPIC, env.NTFY_TOKEN),
    bootLog,
  );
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
  const automationSettings = buildAutomationSettings(env);
  const app = await createOperatorApiApp(appPool, {
    useSetLocalRole: false,
    logLevel: env.LOG_LEVEL,
    prettyLogs,
    runId: env.RUN_ID,
    internalProxySecret: env.OPERATOR_API_SECRET,
    actionTokenSecret,
    alertSink,
    ntfyTopic: env.NTFY_TOPIC,
    appPublicUrl: env.APP_PUBLIC_URL,
    keyRing,
    masterKeyFile: env.MASTER_KEY_FILE,
    mediaStorage,
    automation: automationSettings,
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
    runId: env.RUN_ID,
    log: app.log,
    automation: automationSettings
      ? { settings: automationSettings, keyRing, photos: mediaStorage }
      : undefined,
  });

  registerGracefulShutdown(async (signal) => {
    app.log.info({ event: 'worker.shutdown', signal }, 'shutting down resale-worker');
    await scheduler.stop();
    await app.close();
    await Promise.all([appPool.close(), dispatcherPool.close()]);
  });
}
