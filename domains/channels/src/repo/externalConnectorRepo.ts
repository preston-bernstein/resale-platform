import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import type { EnvelopeCiphertext } from '#generic/security/crypto.js';
import type { ChannelId } from '#product/coreTypes.js';
import { byteaColumn, channelIdColumn, queryRow, queryRows } from '#product/dbRows.js';

const storedExternalConnectorRow = z.object({
  channel: channelIdColumn,
  endpoint_url: z.string(),
  encrypted_secret: byteaColumn,
  wrapped_dek: byteaColumn,
  key_version: z.number().int(),
  timeout_ms: z.number().int(),
  is_enabled: z.boolean(),
  updated_at: z.string(),
}) satisfies z.ZodType<StoredExternalConnectorRow>;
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

const externalConnectorSummaryRow = storedExternalConnectorRow.pick({
  channel: true,
  endpoint_url: true,
  timeout_ms: true,
  is_enabled: true,
  updated_at: true,
});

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
  return queryRow(
    tx,
    storedExternalConnectorRow,
    `SELECT channel, endpoint_url, encrypted_secret, wrapped_dek, key_version,
            timeout_ms, is_enabled, updated_at::text AS updated_at
     FROM channels.external_connectors
     WHERE channel = $1`,
    [channel],
  );
}

export async function listExternalConnectorRows(tx: DbClient): Promise<ExternalConnectorSummary[]> {
  const res = await queryRows(
    tx,
    externalConnectorSummaryRow,
    `SELECT channel, endpoint_url, timeout_ms, is_enabled, updated_at::text AS updated_at
     FROM channels.external_connectors
     ORDER BY channel ASC`,
  );
  return res.map((r) => ({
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
