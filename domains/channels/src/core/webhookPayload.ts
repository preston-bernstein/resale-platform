import { z } from 'zod';
import { HTTP_STATUS } from '#generic/errors.js';

export const REPLAY_TOLERANCE_SECONDS = 300;
export const MAX_WEBHOOK_BODY_BYTES = 1_048_576;
const MS_PER_SECOND = 1000;

export type WebhookChannel = 'ebay' | 'reverb' | 'etsy';
export const SUPPORTED_WEBHOOK_CHANNELS: ReadonlySet<WebhookChannel> = new Set<WebhookChannel>([
  'ebay',
  'reverb',
  'etsy',
]);

const inboundWebhookBodySchema = z
  .object({
    event_id: z.string().trim().min(1).optional(),
    notification: z
      .object({
        notificationId: z.string().trim().min(1).optional(),
        publishDate: z.string().min(1).optional(),
      })
      .passthrough()
      .optional(),
    metadata: z
      .object({ topic: z.string().trim().min(1).optional() })
      .passthrough()
      .optional(),
    topic: z.string().trim().min(1).optional(),
    event_type: z.string().trim().min(1).optional(),
    timestamp: z.number().optional(),
  })
  .passthrough();

export type InboundWebhookBody = z.infer<typeof inboundWebhookBodySchema>;

export type WebhookHttpStatus =
  | typeof HTTP_STATUS.ACCEPTED
  | typeof HTTP_STATUS.BAD_REQUEST
  | typeof HTTP_STATUS.UNAUTHORIZED
  | typeof HTTP_STATUS.NOT_FOUND;

export interface WebhookIngestResult {
  httpStatus: WebhookHttpStatus;
  deduplicated?: boolean;
  reason?: string;
}

export function isTimestampWithinReplayWindow(
  timestampSeconds: number,
  nowSeconds: number,
  toleranceSeconds = REPLAY_TOLERANCE_SECONDS,
): boolean {
  return (
    Number.isFinite(timestampSeconds) && Math.abs(nowSeconds - timestampSeconds) <= toleranceSeconds
  );
}

export function parseInboundWebhookPayload(
  rawBody: Buffer,
  nowSeconds: number,
): { ok: true; body: InboundWebhookBody } | { ok: false; reason: string } {
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return { ok: false, reason: 'Malformed JSON body' };
  }
  const parsed = inboundWebhookBodySchema.safeParse(rawJson);
  if (!parsed.success) return { ok: false, reason: 'Invalid webhook payload structure' };
  const pubDate = parsed.data.notification?.publishDate;
  if (
    pubDate &&
    !isTimestampWithinReplayWindow(Math.floor(Date.parse(pubDate) / MS_PER_SECOND), nowSeconds)
  ) {
    return { ok: false, reason: 'eBay publishDate outside ±5 minute replay window' };
  }
  if (
    parsed.data.timestamp !== undefined &&
    !isTimestampWithinReplayWindow(parsed.data.timestamp, nowSeconds)
  ) {
    return { ok: false, reason: 'Payload timestamp outside ±5 minute replay window' };
  }
  return { ok: true, body: parsed.data };
}

export function validateWebhookRequestEnvelope(params: {
  rawBody: Buffer;
  signatureHeader: string | undefined;
  timestampHeader?: string | undefined;
  nowSeconds: number;
}): WebhookIngestResult | null {
  if (params.rawBody.length === 0 || params.rawBody.length > MAX_WEBHOOK_BODY_BYTES) {
    return { httpStatus: HTTP_STATUS.BAD_REQUEST, reason: 'Invalid webhook payload size' };
  }
  if (!params.signatureHeader?.trim()) {
    return { httpStatus: HTTP_STATUS.UNAUTHORIZED, reason: 'Missing signature header' };
  }
  if (
    params.timestampHeader !== undefined &&
    (params.timestampHeader.trim() === '' ||
      !isTimestampWithinReplayWindow(Number(params.timestampHeader), params.nowSeconds))
  ) {
    return {
      httpStatus: HTTP_STATUS.BAD_REQUEST,
      reason: 'Timestamp outside ±5 minute replay window',
    };
  }
  return null;
}
