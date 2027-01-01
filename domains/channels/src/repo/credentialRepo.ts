import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import type { EnvelopeCiphertext } from '#generic/security/crypto.js';
import { byteaColumn, queryRow, queryRows, timestamptzColumn } from '#product/dbRows.js';

export const credentialEnvelopeRow = z.object({
  encrypted_payload: byteaColumn,
  wrapped_dek: byteaColumn,
  key_version: z.number().int(),
}) satisfies z.ZodType<CredentialEnvelopeRow>;
export interface CredentialEnvelopeRow {
  encrypted_payload: Uint8Array;
  wrapped_dek: Uint8Array;
  key_version: number;
}

const storedCredentialRow = z.object({
  ...credentialEnvelopeRow.shape,
  access_expires_at: timestamptzColumn.nullable(),
  token_version: z.number().int(),
}) satisfies z.ZodType<StoredCredentialRow>;
export type StoredCredentialRow = CredentialEnvelopeRow & {
  access_expires_at: Date | null;
  token_version: number;
};

const rotatableCredentialRow = z.object({
  ...credentialEnvelopeRow.shape,
  connection_id: z.string(),
  token_version: z.number().int(),
}) satisfies z.ZodType<RotatableCredentialRow>;
export type RotatableCredentialRow = CredentialEnvelopeRow & {
  connection_id: string;
  token_version: number;
};

export async function upsertEncryptedCredentials(
  tx: DbClient,
  params: {
    connectionId: string;
    authScheme: 'oauth2' | 'oauth2_pkce' | 'oauth1a' | 'pat' | 'session_cookie';
    envelope: EnvelopeCiphertext;
    accessExpiresAtIso: string | null;
  },
): Promise<void> {
  await tx.query(
    `INSERT INTO channels.credentials (
       connection_id, auth_scheme, encrypted_payload, wrapped_dek, key_version, access_expires_at, token_version
     ) VALUES ($1, $2, $3, $4, $5, $6, 1)
     ON CONFLICT (connection_id) DO UPDATE SET
       auth_scheme = excluded.auth_scheme, encrypted_payload = excluded.encrypted_payload,
       wrapped_dek = excluded.wrapped_dek, key_version = excluded.key_version,
       access_expires_at = excluded.access_expires_at,
       token_version = channels.credentials.token_version + 1, updated_at = now()`,
    [
      params.connectionId,
      params.authScheme,
      params.envelope.encryptedPayload,
      params.envelope.wrappedDek,
      params.envelope.keyVersion,
      params.accessExpiresAtIso,
    ],
  );
}

export async function findCredentialEnvelopeRow(
  tx: DbClient,
  connectionId: string,
): Promise<StoredCredentialRow | null> {
  return queryRow(
    tx,
    storedCredentialRow,
    `SELECT encrypted_payload, wrapped_dek, key_version, access_expires_at, token_version
     FROM channels.credentials WHERE connection_id = $1`,
    [connectionId],
  );
}

export async function listStaleKeyVersionRows(
  tx: DbClient,
  currentKeyVersion: number,
): Promise<RotatableCredentialRow[]> {
  return queryRows(
    tx,
    rotatableCredentialRow,
    `SELECT connection_id, encrypted_payload, wrapped_dek, key_version, token_version
     FROM channels.credentials WHERE key_version <> $1 FOR UPDATE`,
    [currentKeyVersion],
  );
}

export async function updateWrappedDekRow(
  tx: DbClient,
  params: {
    connectionId: string;
    wrappedDek: Buffer;
    newKeyVersion: number;
    oldKeyVersion: number;
    tokenVersion: number;
  },
): Promise<boolean> {
  const upd = await tx.query(
    `UPDATE channels.credentials SET wrapped_dek = $2, key_version = $3, updated_at = now()
     WHERE connection_id = $1 AND key_version = $4 AND token_version = $5`,
    [
      params.connectionId,
      params.wrappedDek,
      params.newKeyVersion,
      params.oldKeyVersion,
      params.tokenVersion,
    ],
  );
  return (upd.rowCount ?? 0) > 0;
}

export async function markConnectionActionRequired(
  tx: DbClient,
  connectionId: string,
): Promise<void> {
  await tx.query(`UPDATE channels.connections SET status = 'action_required' WHERE id = $1`, [
    connectionId,
  ]);
}

export async function casUpdateEncryptedCredentials(
  tx: DbClient,
  params: {
    connectionId: string;
    envelope: EnvelopeCiphertext;
    expiresAtIso: string;
    expectedVersion: number;
  },
): Promise<boolean> {
  const res = await tx.query(
    `UPDATE channels.credentials
     SET encrypted_payload = $2, wrapped_dek = $3, key_version = $4,
         access_expires_at = $5, token_version = token_version + 1, updated_at = now()
     WHERE connection_id = $1 AND token_version = $6`,
    [
      params.connectionId,
      params.envelope.encryptedPayload,
      params.envelope.wrappedDek,
      params.envelope.keyVersion,
      params.expiresAtIso,
      params.expectedVersion,
    ],
  );
  return (res.rowCount ?? 0) > 0;
}
