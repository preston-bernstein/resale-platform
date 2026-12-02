import type { DbClient } from '#generic/db.js';
import type { ChannelId, ExecutionMode } from '#product/coreTypes.js';

export interface ChannelConnectionSummaryRow {
  id: string;
  channel: ChannelId;
  environment: string;
  execution_mode: ExecutionMode;
  status: string;
  external_account_id: string | null;
  circuit_state: string;
  consecutive_failures: number;
  open_until: string | null;
  last_error: string | null;
  has_active_consent: boolean;
  has_credentials: boolean;
  updated_at: string;
}

export interface QueuedInboundWebhookRow {
  id: number;
  tenant_id: string;
  connection_id: string;
  channel: ChannelId;
  external_event_id: string;
  event_topic: string;
  raw_payload: Record<string, unknown>;
}

export async function listChannelConnectionRows(
  tx: DbClient,
): Promise<ChannelConnectionSummaryRow[]> {
  const res = await tx.query<ChannelConnectionSummaryRow>(
    `SELECT c.id, c.channel, c.environment, c.execution_mode, c.status, c.external_account_id,
            COALESCE(h.circuit_state, 'closed') AS circuit_state,
            COALESCE(h.consecutive_failures, 0) AS consecutive_failures,
            h.open_until::text AS open_until,
            h.last_error,
            EXISTS (
              SELECT 1 FROM channels.automation_consents ac
              WHERE ac.connection_id = c.id AND ac.revoked_at IS NULL
            ) AS has_active_consent,
            EXISTS (
              SELECT 1 FROM channels.credentials cred
              WHERE cred.connection_id = c.id
            ) AS has_credentials,
            c.updated_at::text AS updated_at
     FROM channels.connections c
     LEFT JOIN channels.connection_health h ON h.connection_id = c.id
     ORDER BY c.channel ASC`,
  );
  return res.rows;
}

export async function upsertChannelConnectionRow(
  tx: DbClient,
  params: { channel: ChannelId; executionMode: ExecutionMode; environment?: string },
): Promise<string> {
  const env = params.environment ?? 'production';
  const res = await tx.query<{ id: string }>(
    `INSERT INTO channels.connections (channel, environment, execution_mode, status)
     VALUES ($1, $2, $3, 'active')
     ON CONFLICT (tenant_id, channel, environment) DO UPDATE
       SET execution_mode = EXCLUDED.execution_mode
     RETURNING id`,
    [params.channel, env, params.executionMode],
  );
  return res.rows[0]?.id ?? '';
}

export async function setActiveConsentRow(
  tx: DbClient,
  connectionId: string,
  enabled: boolean,
  disclosureVersion: string,
): Promise<void> {
  if (!enabled) {
    await tx.query(
      `UPDATE channels.automation_consents
       SET revoked_at = now()
       WHERE connection_id = $1 AND revoked_at IS NULL`,
      [connectionId],
    );
    return;
  }
  await tx.query(
    `INSERT INTO channels.automation_consents (connection_id, disclosure_version)
     SELECT $1, $2
     WHERE NOT EXISTS (
       SELECT 1 FROM channels.automation_consents
       WHERE connection_id = $1 AND revoked_at IS NULL
     )`,
    [connectionId, disclosureVersion],
  );
}

export async function listQueuedInboundWebhookRows(
  tx: DbClient,
  limit: number,
): Promise<QueuedInboundWebhookRow[]> {
  const res = await tx.query<QueuedInboundWebhookRow>(
    `SELECT id::int AS id, tenant_id, connection_id, channel, external_event_id,
            event_topic, raw_payload
     FROM channels.inbound_webhooks
     WHERE status = 'queued'
     ORDER BY id ASC
     LIMIT $1`,
    [limit],
  );
  return res.rows;
}

export async function markInboundWebhookStatusRow(
  tx: DbClient,
  webhookId: number,
  status: 'processed' | 'ignored' | 'dead_letter',
): Promise<void> {
  await tx.query(
    `UPDATE channels.inbound_webhooks
     SET status = $2, processed_at = now()
     WHERE id = $1 AND status = 'queued'`,
    [webhookId, status],
  );
}

export async function queryDegradedChannelCount(tx: DbClient): Promise<number> {
  const res = await tx.query<{ degraded: number }>(
    `SELECT count(*)::int AS degraded
     FROM channels.connections c
     LEFT JOIN channels.connection_health h ON h.connection_id = c.id
     WHERE c.status = 'action_required' OR COALESCE(h.circuit_state, 'closed') = 'open'`,
  );
  return res.rows[0]?.degraded ?? 0;
}
