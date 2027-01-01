import {
  type ChannelConnectionLookupRow,
  type ConsumedOAuthStateRow,
  channelConnectionLookupRow,
  channelOnlyRow,
  consumedOAuthStateRow,
  type StoredAppCredentialsRow,
  storedAppCredentialsRow,
} from './tier1AuthRows.js';

export type {
  ChannelConnectionLookupRow,
  ConsumedOAuthStateRow,
  StoredAppCredentialsRow,
} from './tier1AuthRows.js';

import type { DbClient } from '#generic/db.js';
import type { EnvelopeCiphertext } from '#generic/security/crypto.js';
import type { ChannelId } from '#product/coreTypes.js';
import { queryRow, queryRows } from '#product/dbRows.js';
import type { ChannelEnvironment } from '../core/tier1AuthConfig.js';

export async function upsertAppCredentialsRow(
  tx: DbClient,
  params: { channel: ChannelId; environment: ChannelEnvironment; envelope: EnvelopeCiphertext },
): Promise<void> {
  const { channel, environment, envelope } = params;
  await tx.query(
    `INSERT INTO channels.app_credentials (
       channel, environment, encrypted_payload, wrapped_dek, key_version
     ) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (tenant_id, channel, environment) DO UPDATE SET
       encrypted_payload = excluded.encrypted_payload,
       wrapped_dek = excluded.wrapped_dek,
       key_version = excluded.key_version,
       updated_at = now()`,
    [channel, environment, envelope.encryptedPayload, envelope.wrappedDek, envelope.keyVersion],
  );
}

export async function findAppCredentialsRow(
  tx: DbClient,
  channel: ChannelId,
  environment: ChannelEnvironment,
): Promise<StoredAppCredentialsRow | null> {
  return queryRow(
    tx,
    storedAppCredentialsRow,
    `SELECT channel, environment, encrypted_payload, wrapped_dek, key_version,
            updated_at::text AS updated_at
     FROM channels.app_credentials
     WHERE channel = $1 AND environment = $2`,
    [channel, environment],
  );
}

export async function listAppCredentialChannels(tx: DbClient): Promise<ChannelId[]> {
  const res = await queryRows(
    tx,
    channelOnlyRow,
    `SELECT DISTINCT channel FROM channels.app_credentials`,
  );
  return res.map((r) => r.channel);
}

export async function insertOAuthStateRow(
  tx: DbClient,
  params: {
    stateHash: string;
    channel: ChannelId;
    environment: ChannelEnvironment;
    callbackUrl: string;
    envelope: EnvelopeCiphertext;
    expiresAtIso: string;
  },
): Promise<void> {
  const { stateHash, channel, environment, callbackUrl, envelope, expiresAtIso } = params;
  await tx.query(
    `INSERT INTO channels.oauth_states (
       state_hash, channel, environment, callback_url,
       encrypted_pkce, wrapped_dek, key_version, expires_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      stateHash,
      channel,
      environment,
      callbackUrl,
      envelope.encryptedPayload,
      envelope.wrappedDek,
      envelope.keyVersion,
      expiresAtIso,
    ],
  );
}

export async function consumeOAuthStateRow(
  tx: DbClient,
  stateHash: string,
): Promise<ConsumedOAuthStateRow | null> {
  return queryRow(
    tx,
    consumedOAuthStateRow,
    `UPDATE channels.oauth_states
     SET consumed_at = now()
     WHERE state_hash = $1 AND consumed_at IS NULL AND expires_at > now()
     RETURNING channel, environment, callback_url, encrypted_pkce, wrapped_dek, key_version`,
    [stateHash],
  );
}

export async function findChannelConnectionRow(
  tx: DbClient,
  channel: ChannelId,
  environment?: ChannelEnvironment,
): Promise<ChannelConnectionLookupRow | null> {
  return queryRow(
    tx,
    channelConnectionLookupRow,
    `SELECT id, channel, environment, status, metadata_json
     FROM channels.connections
     WHERE channel = $1 AND ($2::text IS NULL OR environment = $2)
     ORDER BY updated_at DESC
     LIMIT 1`,
    [channel, environment ?? null],
  );
}

export async function updateConnectionMetaRow(
  tx: DbClient,
  params: {
    connectionId: string;
    status?: 'active' | 'action_required';
    externalAccountId?: string | null;
    metadataPatch?: Record<string, unknown>;
  },
): Promise<void> {
  await tx.query(
    `UPDATE channels.connections
     SET status = COALESCE($2, status),
         external_account_id = COALESCE($3, external_account_id),
         metadata_json = metadata_json || $4::jsonb,
         updated_at = now()
     WHERE id = $1`,
    [
      params.connectionId,
      params.status ?? null,
      params.externalAccountId ?? null,
      JSON.stringify(params.metadataPatch ?? {}),
    ],
  );
}
