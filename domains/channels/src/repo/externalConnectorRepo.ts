import type { EnvelopeCiphertext } from '#generic/crypto.js';
import type { DbClient } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';

export interface StoredExternalConnectorRow {
  channel: ChannelId;
  endpoint_url: string;
  encrypted_secret: Uint8Array;
  wrapped_dek: Uint8Array;
  key_version: number;
  timeout_ms: number;
  is_enabled: boolean;
  updated_at: string;
}

export interface ExternalConnectorSummary {
  channel: ChannelId;
  endpointUrl: string;
  timeoutMs: number;
  isEnabled: boolean;
  updatedAt: string;
}

export async function upsertExternalConnectorRow(
  tx: DbClient,
  params: {
    channel: ChannelId;
    endpointUrl: string;
    envelope: EnvelopeCiphertext;
    timeoutMs: number;
    isEnabled: boolean;
  },
): Promise<void> {
  const { channel, endpointUrl, envelope, timeoutMs, isEnabled } = params;
  await tx.query(
    `INSERT INTO channels.external_connectors (
       channel, endpoint_url, encrypted_secret, wrapped_dek, key_version, timeout_ms, is_enabled
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (tenant_id, channel) DO UPDATE SET
       endpoint_url = excluded.endpoint_url,
       encrypted_secret = excluded.encrypted_secret,
       wrapped_dek = excluded.wrapped_dek,
       key_version = excluded.key_version,
       timeout_ms = excluded.timeout_ms,
       is_enabled = excluded.is_enabled,
       updated_at = now()`,
    [
      channel,
      endpointUrl,
      envelope.encryptedPayload,
      envelope.wrappedDek,
      envelope.keyVersion,
      timeoutMs,
      isEnabled,
    ],
  );
}

export async function findExternalConnectorRow(
  tx: DbClient,
  channel: ChannelId,
): Promise<StoredExternalConnectorRow | null> {
  const res = await tx.query<StoredExternalConnectorRow>(
    `SELECT channel, endpoint_url, encrypted_secret, wrapped_dek, key_version,
            timeout_ms, is_enabled, updated_at::text AS updated_at
     FROM channels.external_connectors
     WHERE channel = $1`,
    [channel],
  );
  return res.rows[0] ?? null;
}

export async function listExternalConnectorRows(tx: DbClient): Promise<ExternalConnectorSummary[]> {
  const res = await tx.query<{
    channel: ChannelId;
    endpoint_url: string;
    timeout_ms: number;
    is_enabled: boolean;
    updated_at: string;
  }>(
    `SELECT channel, endpoint_url, timeout_ms, is_enabled, updated_at::text AS updated_at
     FROM channels.external_connectors
     ORDER BY channel ASC`,
  );
  return res.rows.map((r) => ({
    channel: r.channel,
    endpointUrl: r.endpoint_url,
    timeoutMs: r.timeout_ms,
    isEnabled: r.is_enabled,
    updatedAt: r.updated_at,
  }));
}

export async function deleteExternalConnectorRow(
  tx: DbClient,
  channel: ChannelId,
): Promise<boolean> {
  const res = await tx.query(`DELETE FROM channels.external_connectors WHERE channel = $1`, [
    channel,
  ]);
  return (res.rowCount ?? 0) > 0;
}
