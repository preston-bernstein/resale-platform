import type { DestinationStream } from 'pino';
import {
  ingestVerifiedWebhook,
  MAX_WEBHOOK_BODY_BYTES,
  type PublicKeyResolver,
} from '#channels/webhookIngress';
import { createPgPool, type DbPool } from '#generic/db.js';
import { isMainModule, parseEnv } from '#generic/env.js';
import {
  createPrometheusMetrics,
  createServiceApp,
  HTTP_STATUS,
  type PrometheusMetrics,
  registerGracefulShutdown,
} from '#generic/http/http.js';
import { createLogger } from '#generic/logging/logger.js';
import { MARKETPLACE_SECRET_PATTERNS } from '#product/scrub.js';
import { buildCachedEbayPublicKeyResolver, configuredEbayKeyResolver } from './ebayKeyCache.js';
import {
  CHANNEL_SIGNATURE_HEADER,
  logWebhookOutcome,
  readSingleHeader,
  redactWebhookPathToken,
  WEBHOOK_POOL_MAX,
  WEBHOOK_RATE_LIMIT_MAX,
  webhookEnvSchema,
  webhookParamsSchema,
} from './webhookHttp.js';

export { buildCachedEbayPublicKeyResolver, redactWebhookPathToken };

/**
 * Isolated, minimal, unprivileged public webhook ingress Fastify service.
 * Connects strictly via `webhook_ingestor` role (zero access to OAuth credentials or inventory).
 */
export async function createWebhookIngressApp(params: {
  pool: DbPool;
  resolveEbayPublicKey?: PublicKeyResolver | undefined;
  loggerEnabled?: boolean;
  logLevel?: string;
  prettyLogs?: boolean;
  logDestination?: DestinationStream;
  metrics?: PrometheusMetrics;
  runId?: string | undefined;
}) {
  const app = await createServiceApp({
    service: 'webhook-ingress',
    bodyLimitBytes: MAX_WEBHOOK_BODY_BYTES,
    trustProxy: true,
    redactRequestUrl: redactWebhookPathToken,
    loggerEnabled: params.loggerEnabled,
    logLevel: params.logLevel,
    prettyLogs: params.prettyLogs,
    logDestination: params.logDestination,
    runId: params.runId,
    logSecretPatterns: MARKETPLACE_SECRET_PATTERNS,
    rateLimit: { max: WEBHOOK_RATE_LIMIT_MAX, timeWindow: '1 minute' },
    countRequestsInto: params.metrics,
    readinessCheck: async () => {
      await params.pool.query('SELECT 1');
    },
  });
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
  registerWebhookRoute(app, params.pool, params.resolveEbayPublicKey);
  return app;
}

/**
 * Serves `/metrics` for the ingress on its own port, which the public proxy never routes to.
 * WHY: the public app counts requests into `resale_webhook_http_requests_total` and
 * `resale_webhook_http_request_duration_seconds`; docker/slo.yaml measures its objectives from them.
 */
export async function createIngressMetricsApp(
  metrics: PrometheusMetrics,
  params: { loggerEnabled?: boolean; logLevel?: string; runId?: string | undefined } = {},
) {
  return createServiceApp({
    service: 'webhook-ingress-metrics',
    bodyLimitBytes: 1024,
    loggerEnabled: params.loggerEnabled,
    logLevel: params.logLevel,
    runId: params.runId,
    logSecretPatterns: MARKETPLACE_SECRET_PATTERNS,
    serveMetricsFrom: metrics,
  });
}

if (isMainModule(import.meta.url)) {
  const env = parseEnv(webhookEnvSchema);
  const prettyLogs = env.LOG_PRETTY === 'true';
  const bootLog = createLogger('webhook-ingress', {
    level: env.LOG_LEVEL,
    pretty: prettyLogs,
    runId: env.RUN_ID,
    extraPatterns: MARKETPLACE_SECRET_PATTERNS,
  });
  const pool = createPgPool({
    connectionString: env.WEBHOOK_INGESTOR_DATABASE_URL,
    applicationName: 'resale-webhook-ingress',
    max: WEBHOOK_POOL_MAX,
    onError: (err) => bootLog.error({ event: 'db.pool.error', err }, 'idle webhook pool error'),
  });
  const resolveEbayPublicKey = configuredEbayKeyResolver(env);
  const metrics = createPrometheusMetrics('webhook-ingress', 'resale_webhook');
  const app = await createWebhookIngressApp({
    pool,
    resolveEbayPublicKey,
    logLevel: env.LOG_LEVEL,
    prettyLogs,
    metrics,
    runId: env.RUN_ID,
  });
  const metricsApp = await createIngressMetricsApp(metrics, {
    logLevel: env.LOG_LEVEL,
    runId: env.RUN_ID,
  });
  await metricsApp.listen({ host: env.HOST, port: env.METRICS_PORT });
  await app.listen({ host: env.HOST, port: env.PORT });
  app.log.info({ event: 'webhook.started', host: env.HOST, port: env.PORT }, 'webhook-ingress up');
  registerGracefulShutdown(async (signal) => {
    app.log.info({ event: 'webhook.shutdown', signal }, 'shutting down webhook-ingress');
    await app.close();
    await metricsApp.close();
    await pool.close();
  });
}

function registerWebhookRoute(
  app: Awaited<ReturnType<typeof createServiceApp>>,
  pool: DbPool,
  resolveEbayPublicKey?: PublicKeyResolver,
): void {
  app.post<{ Params: { channel: string; pathToken: string } }>(
    '/webhooks/:channel/:pathToken',
    async (req, reply) => {
      const parsed = webhookParamsSchema.safeParse(req.params);
      if (!parsed.success) return reply.notFound('Not Found');
      const sig = readSingleHeader(req.headers, CHANNEL_SIGNATURE_HEADER[parsed.data.channel]);
      const ts = readSingleHeader(req.headers, 'x-webhook-timestamp');
      if (!sig.ok || !ts.ok) {
        return reply.badRequest('Duplicate webhook security headers are not allowed');
      }
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const result = await ingestVerifiedWebhook({
        pool,
        channel: parsed.data.channel,
        pathToken: parsed.data.pathToken,
        rawBody,
        signatureHeader: sig.value,
        timestampHeader: ts.value,
        resolveEbayPublicKey,
      });
      logWebhookOutcome(req.log, parsed.data.channel, result);
      const payload =
        result.httpStatus === HTTP_STATUS.ACCEPTED
          ? { accepted: true, deduplicated: result.deduplicated ?? false }
          : { error: result.reason ?? 'Rejected' };
      return reply.code(result.httpStatus).send(payload);
    },
  );
}
