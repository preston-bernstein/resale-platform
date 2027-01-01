import { addSeconds } from 'date-fns';
import { type DbPool, withTenantTx } from '#generic/db.js';
import { NotFoundError, ValidationError } from '#generic/errors.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import {
  decryptEnvelope,
  type EnvelopeCiphertext,
  encryptEnvelope,
  type KeyRing,
} from '#generic/security/crypto.js';
import { type DbPool, withTenantTx } from '#generic/db.js';
import { NotFoundError, unwrap, ValidationError } from '#generic/errors.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import type { RefreshTokenFn } from '#generic/security/oauth.js';
import { type ChannelId, DB_ROLES } from '#product/coreTypes.js';
import { ConnectorAuthRevokedError } from '../core/errors.js';
import { buildAadScope, isInvalidGrantError } from '../core/rateLimits.js';
import { type OAuthTokenPayload, oauthTokenSchema } from '../core/storedSecrets.js';
import {
  type CredentialEnvelopeRow,
  casUpdateEncryptedCredentials,
  findCredentialEnvelopeRow,
  markConnectionActionRequired,
} from '../repo/credentialRepo.js';

export const APP_TX_OPTIONS = { role: DB_ROLES.APP } as const;

export type { OAuthTokenPayload };

export interface CasRefreshParams {
  pool: DbPool;
  keyRing: KeyRing;
  alertSink?: AlertSink | undefined;
  reconnectUrl?: string | undefined;
  tenantId: string;
  connectionId: string;
  channel: ChannelId;
  expectedVersion: number;
  refreshToken: string;
  scopes?: string[] | undefined;
  refreshFn: RefreshTokenFn;
}

export function toEnvelope(row: CredentialEnvelopeRow): EnvelopeCiphertext {
  return {
    encryptedPayload: Buffer.from(row.encrypted_payload),
    wrappedDek: Buffer.from(row.wrapped_dek),
    keyVersion: row.key_version,
  };
}

export async function loadDecryptedCredentialRow(
  pool: DbPool,
  keyRing: KeyRing,
  tenantId: string,
  connectionId: string,
) {
  return withTenantTx(
    pool,
    tenantId,
    async (tx) => {
      const row = await findCredentialEnvelopeRow(tx, connectionId);
      if (!row) throw new NotFoundError('Credentials', connectionId, 'CREDENTIALS_NOT_FOUND');
      return {
        payload: decryptEnvelope(
          keyRing,
          unwrap(buildAadScope(tenantId, connectionId)),
          toEnvelope(row),
          oauthTokenSchema,
        ),
        accessExpiresAt: row.access_expires_at ? new Date(row.access_expires_at) : null,
        tokenVersion: row.token_version,
      };
    },
    APP_TX_OPTIONS,
  );
}

async function handleInvalidGrant(params: CasRefreshParams): Promise<string> {
  const { pool, keyRing, tenantId, connectionId, channel, reconnectUrl } = params;
  const latest = await loadDecryptedCredentialRow(pool, keyRing, tenantId, connectionId);
  if (latest.tokenVersion > params.expectedVersion) return latest.payload.accessToken;
  await withTenantTx(
    pool,
    tenantId,
    (tx) => markConnectionActionRequired(tx, connectionId),
    APP_TX_OPTIONS,
  );
  const viewActions = reconnectUrl
    ? [{ action: 'view' as const, label: 'Reconnect Channel', url: reconnectUrl }]
    : undefined;
  await trySendAlert(params.alertSink, {
    title: `Reconnect ${channel}: OAuth token revoked`,
    body: `Connection ${connectionId} returned invalid_grant. Re-authorize in your homelab settings.`,
    priority: 'high',
    tags: ['key', 'warning'],
    clickUrl: reconnectUrl,
    actions: viewActions,
  });
  throw new ConnectorAuthRevokedError(channel, connectionId);
}

function assertPositiveExpiresInSeconds(seconds: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new ValidationError(`OAuth refresh expiresInSeconds must be positive, got ${seconds}`);
  }
}

async function persistCasRefresh(
  params: CasRefreshParams,
  refreshed: { accessToken: string; refreshToken?: string | undefined; expiresInSeconds: number },
): Promise<string> {
  const envelope = encryptEnvelope(
    params.keyRing,
    unwrap(buildAadScope(params.tenantId, params.connectionId)),
    {
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken ?? params.refreshToken,
      expiresInSeconds: refreshed.expiresInSeconds,
      ...(params.scopes ? { scopes: params.scopes } : {}),
    },
  );
  const casWon = await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) =>
      casUpdateEncryptedCredentials(tx, {
        connectionId: params.connectionId,
        envelope,
        expiresAtIso: addSeconds(new Date(), refreshed.expiresInSeconds).toISOString(),
        expectedVersion: params.expectedVersion,
      }),
    APP_TX_OPTIONS,
  );
  if (casWon) return refreshed.accessToken;
  const winner = await loadDecryptedCredentialRow(
    params.pool,
    params.keyRing,
    params.tenantId,
    params.connectionId,
  );
  return winner.payload.accessToken;
}

export async function performCasTokenRefresh(params: CasRefreshParams): Promise<string> {
  try {
    const refreshed = await params.refreshFn(params.refreshToken);
    assertPositiveExpiresInSeconds(refreshed.expiresInSeconds);
    return await persistCasRefresh(params, refreshed);
  } catch (err) {
    if (isInvalidGrantError(err)) return handleInvalidGrant(params);
    throw err;
  }
}
