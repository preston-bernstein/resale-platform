import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import { channelIdColumn, queryRow } from '#product/dbRows.js';

const activeWebhookEndpointRow = z.object({
  tenant_id: z.string(),
  connection_id: z.string(),
  channel: channelIdColumn,
  verification_secret: z.string().nullable(),
}) satisfies z.ZodType<ActiveWebhookEndpointRow>;
export interface ActiveWebhookEndpointRow {
  tenant_id: string;
  connection_id: string;
  channel: ChannelId;
  verification_secret: string | null;
}

export async function findActiveWebhookEndpoint(
  tx: DbClient,
  pathToken: string,
  channel: ChannelId,
): Promise<ActiveWebhookEndpointRow | null> {
  return queryRow(
    tx,
    activeWebhookEndpointRow,
    `SELECT tenant_id, connection_id, channel, verification_secret
     FROM channels.webhook_endpoints
     WHERE path_token = $1 AND channel = $2 AND is_active = true`,
    [pathToken, channel],
  );
}

export async function insertInboundWebhookRow(
  tx: DbClient,
  params: {
    tenantId: string;
    connectionId: string;
    channel: ChannelId;
    externalEventId: string;
    topic: string;
    payload: unknown;
  },
): Promise<{ deduplicated: boolean }> {
  const ins = await tx.query(
    `INSERT INTO channels.inbound_webhooks (
       tenant_id, connection_id, channel, external_event_id, event_topic, raw_payload
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT DO NOTHING`,
    [
      params.tenantId,
      params.connectionId,
      params.channel,
      params.externalEventId,
      params.topic,
      JSON.stringify(params.payload),
    ],
  );
  return { deduplicated: (ins.rowCount ?? 0) === 0 };
}
