import { z } from 'zod';
import { SUPPORTED_WEBHOOK_CHANNELS, type WebhookChannel } from '#channels/webhookIngress';
import { optionalEnv } from '#generic/env.js';
import { HTTP_STATUS } from '#generic/http/http.js';

const DEFAULT_WEBHOOK_PORT = 8082;
const DEFAULT_METRICS_PORT = 9102;
export const WEBHOOK_POOL_MAX = 5;
export const WEBHOOK_RATE_LIMIT_MAX = 60;

export const CHANNEL_SIGNATURE_HEADER: Readonly<Record<WebhookChannel, string>> = {
  ebay: 'x-ebay-signature',
  reverb: 'x-reverb-signature',
  etsy: 'x-webhook-signature',
};

export const webhookParamsSchema = z.object({
  channel: z
    .string()
    .refine((c): c is WebhookChannel => SUPPORTED_WEBHOOK_CHANNELS.has(c as WebhookChannel), {
      message: 'Unsupported webhook channel',
    }),
  pathToken: z.string().regex(/^[A-Za-z0-9_-]{24,128}$/, 'Invalid webhook path token'),
});

export const webhookEnvSchema = z.object({
  WEBHOOK_INGESTOR_DATABASE_URL: z.string().trim().min(1),
  EBAY_NOTIFICATION_API_BASE: optionalEnv(z.string().url()),
  EBAY_NOTIFICATION_ACCESS_TOKEN: optionalEnv(z.string().trim().min(1)),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(DEFAULT_WEBHOOK_PORT),
  METRICS_PORT: z.coerce.number().int().positive().default(DEFAULT_METRICS_PORT),
  LOG_LEVEL: z.string().default('info'),
  LOG_PRETTY: z.string().optional(),
  RUN_ID: z.string().optional(),
});

export function redactWebhookPathToken(url: string): string {
  return url.replace(/^(\/webhooks\/[^/]+\/)[^/?#]+/, '$1[REDACTED]');
}

export function readSingleHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): { ok: true; value: string | undefined } | { ok: false } {
  const val = headers[name];
  return Array.isArray(val) ? { ok: false } : { ok: true, value: val };
}

export function logWebhookOutcome(
  log: { info: (o: object, msg: string) => void; warn: (o: object, msg: string) => void },
  channel: WebhookChannel,
  result: { httpStatus: number; deduplicated?: boolean; reason?: string },
): void {
  if (result.httpStatus === HTTP_STATUS.ACCEPTED) {
    const event = result.deduplicated ? 'webhook.deduplicated' : 'webhook.accepted';
    log.info({ event, channel, outcome: 'ok', http_status: result.httpStatus }, 'webhook ingested');
    return;
  }
  log.warn(
    {
      event: 'webhook.rejected',
      channel,
      outcome: 'failed',
      err_type: 'WebhookRejected',
      err_msg: result.reason ?? 'Rejected',
      http_status: result.httpStatus,
      reason: result.reason,
    },
    'webhook rejected',
  );
}
