import { z } from 'zod';
import {
  ingestVerifiedWebhook,
  MAX_WEBHOOK_BODY_BYTES,
  type PublicKeyResolver,
  SUPPORTED_WEBHOOK_CHANNELS,
  type WebhookChannel,
} from '#channels/webhookIngress';
import { createPgPool, type DbPool } from '#generic/db.js';
import { isMainModule, parseEnv } from '#generic/env.js';
import { createServiceApp, HTTP_STATUS, registerGracefulShutdown } from '#generic/http.js';
import { createLogger } from '#generic/logger.js';
import { buildCachedEbayPublicKeyResolver } from './ebayKeyCache.js';

export { buildCachedEbayPublicKeyResolver };

const DEFAULT_WEBHOOK_PORT = 8082;
const WEBHOOK_POOL_MAX = 5;
const WEBHOOK_RATE_LIMIT_MAX = 60;
const CHANNEL_SIGNATURE_HEADER: Readonly<Record<WebhookChannel, string>> = {
  ebay: 'x-ebay-signature',
  reverb: 'x-reverb-signature',
  etsy: 'x-webhook-signature',
};

const webhookParamsSchema = z.object({
  channel: z
    .string()
    .refine((c): c is WebhookChannel => SUPPORTED_WEBHOOK_CHANNELS.has(c as WebhookChannel), {
      message: 'Unsupported webhook channel',
    }),
  pathToken: z.string().regex(/^[A-Za-z0-9_-]{24,128}$/, 'Invalid webhook path token'),
});

const webhookEnvSchema = z.object({
  WEBHOOK_INGESTOR_DATABASE_URL: z.string().min(1),
  EBAY_NOTIFICATION_API_BASE: z.string().url().optional(),
  EBAY_NOTIFICATION_ACCESS_TOKEN: z.string().min(1).optional(),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(DEFAULT_WEBHOOK_PORT),
  LOG_LEVEL: z.string().default('info'),
});

export function redactWebhookPathToken(url: string): string {
  return url.replace(/^(\/webhooks\/[^/]+\/)[^/?]+/, '$1[REDACTED]');
}

function readSingleHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): { ok: true; value: string | undefined } | { ok: false } {
  const val = headers[name];
  if (Array.isArray(val)) return { ok: false };
  return { ok: true, value: val };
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
      const payload =
        result.httpStatus === HTTP_STATUS.ACCEPTED
          ? { accepted: true, deduplicated: result.deduplicated ?? false }
          : { error: result.reason ?? 'Rejected' };
      return reply.code(result.httpStatus).send(payload);
    },
  );
}

/**
 * Isolated, minimal, unprivileged public webhook ingress Fastify service.
 * Connects strictly via `webhook_ingestor` role (zero access to OAuth credentials or inventory).
 */
export async function createWebhookIngressApp(params: {
  pool: DbPool;
  resolveEbayPublicKey?: PublicKeyResolver;
  loggerEnabled?: boolean;
  logLevel?: string;
}) {
  const app = await createServiceApp({
    service: 'webhook-ingress',
    bodyLimitBytes: MAX_WEBHOOK_BODY_BYTES,
    trustProxy: true,
    redactRequestUrl: redactWebhookPathToken,
    loggerEnabled: params.loggerEnabled,
    logLevel: params.logLevel,
    rateLimit: { max: WEBHOOK_RATE_LIMIT_MAX, timeWindow: '1 minute' },
    readinessCheck: async () => {
      await params.pool.query('SELECT 1');
    },
  });

  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', { parseAs: 'buffer' }, (_req, body, done) => {
    done(null, body);
  });

  registerWebhookRoute(app, params.pool, params.resolveEbayPublicKey);
  return app;
}

if (isMainModule(import.meta.url)) {
  const env = parseEnv(webhookEnvSchema);
  const bootLog = createLogger('webhook-ingress', { level: env.LOG_LEVEL });
  const pool = createPgPool({
    connectionString: env.WEBHOOK_INGESTOR_DATABASE_URL,
    applicationName: 'resale-webhook-ingress',
    max: WEBHOOK_POOL_MAX,
    onError: (err) => bootLog.error({ err }, 'idle webhook pool client error'),
  });
  const resolveEbayPublicKey =
    env.EBAY_NOTIFICATION_API_BASE && env.EBAY_NOTIFICATION_ACCESS_TOKEN
      ? buildCachedEbayPublicKeyResolver(
          env.EBAY_NOTIFICATION_API_BASE,
          env.EBAY_NOTIFICATION_ACCESS_TOKEN,
        )
      : undefined;
  const app = await createWebhookIngressApp({
    pool,
    resolveEbayPublicKey,
    logLevel: env.LOG_LEVEL,
  });
  await app.listen({ host: env.HOST, port: env.PORT });
  registerGracefulShutdown(async (signal) => {
    app.log.info({ signal }, 'shutting down webhook-ingress');
    await app.close();
    await pool.close();
  });
}
