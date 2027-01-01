import { type DbClient, withTenantTx } from '#generic/db.js';
import { unwrap, ValidationError } from '#generic/errors.js';
import { decryptEnvelope, encryptEnvelope, type KeyRing } from '#generic/security/crypto.js';
import type { ChannelId } from '#product/coreTypes.js';
import { tier1AppConfigSchema } from '../core/storedSecrets.js';
import {
  assertOAuthChannel,
  assertPatChannel,
  type ChannelEnvironment,
  TIER1_OAUTH_SPECS,
  type Tier1AppConfigPayload,
} from '../core/tier1AuthConfig.js';
import { upsertChannelConnectionRow } from '../repo/operatorChannelRepo.js';
import {
  findAppCredentialsRow,
  listAppCredentialChannels,
  updateConnectionMetaRow,
  upsertAppCredentialsRow,
} from '../repo/tier1AuthRepo.js';
import { OAuthCredentialManager } from './oauthCredentialStore.js';
import { APP_TX_OPTIONS, toEnvelope } from './oauthRefresh.js';
import type {
  ConnectChannelPatParams,
  ConnectChannelPatResult,
  SaveAppCredentialsParams,
  SaveAppCredentialsResult,
} from './tier1AuthTypes.js';

export type {
  ConnectChannelPatParams,
  ConnectChannelPatResult,
  SaveAppCredentialsParams,
  SaveAppCredentialsResult,
};

const appCredsAad = (tenantId: string, channel: ChannelId, env: ChannelEnvironment) =>
  `${tenantId}:app:${channel}:${env}`;

export async function loadDecryptedAppCredentials(
  tx: DbClient,
  keyRing: KeyRing,
  params: { tenantId: string; channel: ChannelId; environment: ChannelEnvironment },
): Promise<Tier1AppConfigPayload | null> {
  const row = await findAppCredentialsRow(tx, params.channel, params.environment);
  if (!row) return null;
  return decryptEnvelope(
    keyRing,
    appCredsAad(params.tenantId, params.channel, params.environment),
    toEnvelope(row),
    tier1AppConfigSchema,
  );
}

export function listConfiguredAppCredentialChannels(tx: DbClient): Promise<ChannelId[]> {
  return listAppCredentialChannels(tx);
}

export async function connectChannelPat(
  params: ConnectChannelPatParams,
): Promise<ConnectChannelPatResult> {
  const channel = unwrap(assertPatChannel(params.channel));
  const token = trimOptional(params.token);
  if (!token) throw new ValidationError('Personal Access Token must not be empty');
  const environment = params.environment ?? 'production';
  const userAgent = trimOptional(params.userAgent);
  const connectionId = await withTenantTx(
    params.pool,
    params.tenantId,
    async (tx) => {
      const id = await upsertChannelConnectionRow(tx, {
        channel,
        executionMode: 'api',
        environment,
      });
      await updateConnectionMetaRow(tx, {
        connectionId: id,
        status: 'active',
        metadataPatch: userAgent ? { userAgent } : {},
      });
      return id;
    },
    APP_TX_OPTIONS,
  );
  await new OAuthCredentialManager(params.pool, params.keyRing).storeCredentials({
    tenantId: params.tenantId,
    connectionId,
    authScheme: 'pat',
    payload: { accessToken: token },
    accessExpiresAt: null,
  });
  return { connectionId, channel, environment, authScheme: 'pat', status: 'active' };
}

export async function saveChannelAppCredentials(
  params: SaveAppCredentialsParams,
): Promise<SaveAppCredentialsResult> {
  const channel = unwrap(assertOAuthChannel(params.channel));
  const normalized = normalizeAppConfig(channel, params.config);
  const environment = params.environment ?? 'production';
  const envelope = encryptEnvelope(
    params.keyRing,
    appCredsAad(params.tenantId, channel, environment),
    normalized,
  );
  await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) => upsertAppCredentialsRow(tx, { channel, environment, envelope }),
    APP_TX_OPTIONS,
  );
  return {
    channel,
    environment,
    configured: true,
    hasClientSecret: Boolean(normalized.clientSecret),
    ruName: normalized.ruName ?? null,
    shopId: normalized.shopId ?? null,
  };
}

function trimOptional(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  return trimmed === '' ? undefined : trimmed;
}

function normalizeAppConfig(
  channel: 'ebay' | 'etsy',
  config: Tier1AppConfigPayload,
): Tier1AppConfigPayload {
  const clientId = trimOptional(config.clientId);
  if (!clientId) throw new ValidationError('clientId is required');
  const clientSecret = trimOptional(config.clientSecret);
  if (TIER1_OAUTH_SPECS[channel].requiresClientSecret && !clientSecret) {
    throw new ValidationError(`${channel} requires a clientSecret`);
  }
  const ruName = trimOptional(config.ruName);
  const shopId = trimOptional(config.shopId);
  const scopes = trimOptional(config.scopes);
  return {
    clientId,
    ...(clientSecret ? { clientSecret } : {}),
    ...(ruName ? { ruName } : {}),
    ...(shopId ? { shopId } : {}),
    ...(scopes ? { scopes } : {}),
  };
}
