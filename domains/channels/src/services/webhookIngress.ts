import { type DbPool, withRoleTx } from '#generic/db.js';
import { HTTP_STATUS } from '#generic/errors.js';
import { sha256Hex } from '#generic/security/crypto.js';
import { type ChannelId, DB_ROLES } from '#product/coreTypes.js';
import {
  type EbaySignatureHeader,
  isTimestampWithinReplayWindow,
  MAX_WEBHOOK_BODY_BYTES,
  type PublicKeyResolver,
  parseInboundWebhookPayload,
  REPLAY_TOLERANCE_SECONDS,
  SUPPORTED_WEBHOOK_CHANNELS,
  validateWebhookRequestEnvelope,
  verifyEbayEcdsaSignature,
  verifyEndpointSignature,
  verifyHmacSha256Signature,
  type WebhookChannel,
  type WebhookHttpStatus,
  type WebhookIngestResult,
} from '../core/webhookVerify.js';
import { findActiveWebhookEndpoint, insertInboundWebhookRow } from '../repo/webhookRepo.js';

export {
  type EbaySignatureHeader,
  isTimestampWithinReplayWindow,
  MAX_WEBHOOK_BODY_BYTES,
  type PublicKeyResolver,
  REPLAY_TOLERANCE_SECONDS,
  SUPPORTED_WEBHOOK_CHANNELS,
  verifyEbayEcdsaSignature,
  verifyHmacSha256Signature,
  type WebhookChannel,
  type WebhookHttpStatus,
  type WebhookIngestResult,
};

const MS_PER_SECOND = 1000;

/**
 * Isolated public webhook ingestion handler (runs strictly under `webhook_ingestor` role!).
 */
export async function ingestVerifiedWebhook(params: {
  pool: DbPool;
  channel: ChannelId;
  pathToken: string;
  rawBody: Buffer;
  signatureHeader: string | undefined;
  timestampHeader?: string | undefined;
  resolveEbayPublicKey?: PublicKeyResolver | undefined;
}): Promise<WebhookIngestResult> {
  const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND);
  const preError = validateWebhookRequestEnvelope({ ...params, nowSeconds });
  if (preError) return preError;
  const endpoint = await withRoleTx(params.pool, DB_ROLES.WEBHOOK_INGESTOR, (tx) =>
    findActiveWebhookEndpoint(tx, params.pathToken, params.channel),
  );
  if (!endpoint) {
    return { httpStatus: HTTP_STATUS.NOT_FOUND, reason: 'Unknown or inactive webhook endpoint' };
  }
  const validSig = await verifyEndpointSignature({
    channel: params.channel,
    rawBody: params.rawBody,
    signatureHeader: params.signatureHeader ?? '',
    verificationSecret: endpoint.verification_secret,
    resolveEbayPublicKey: params.resolveEbayPublicKey,
  });
  if (!validSig) {
    return { httpStatus: HTTP_STATUS.UNAUTHORIZED, reason: 'Invalid cryptographic signature' };
  }
  const payload = parseInboundWebhookPayload(params.rawBody, nowSeconds);
  if (!payload.ok) return { httpStatus: HTTP_STATUS.BAD_REQUEST, reason: payload.reason };
  return persistVerifiedPayload(params.pool, endpoint, params.rawBody, payload.body);
}

async function persistVerifiedPayload(
  pool: DbPool,
  endpoint: { tenant_id: string; connection_id: string; channel: ChannelId },
  rawBody: Buffer,
  body: {
    event_id?: string | undefined;
    notification?: { notificationId?: string | undefined } | undefined;
    metadata?: { topic?: string | undefined } | undefined;
    topic?: string | undefined;
    event_type?: string | undefined;
  },
): Promise<WebhookIngestResult> {
  const externalEventId = body.event_id ?? body.notification?.notificationId ?? sha256Hex(rawBody);
  const topic = body.metadata?.topic ?? body.topic ?? body.event_type ?? 'unknown';
  const { deduplicated } = await withRoleTx(pool, DB_ROLES.WEBHOOK_INGESTOR, (tx) =>
    insertInboundWebhookRow(tx, {
      tenantId: endpoint.tenant_id,
      connectionId: endpoint.connection_id,
      channel: endpoint.channel,
      externalEventId,
      topic,
      payload: body,
    }),
  );
  return { httpStatus: HTTP_STATUS.ACCEPTED, deduplicated };
}
