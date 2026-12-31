import { addSeconds } from 'date-fns';
import { decryptEnvelope, type KeyRing, sha256Hex } from '#generic/crypto.js';
import { type DbPool, withTenantTx } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { exchangeOAuth2AuthorizationCode, type OAuth2TokenResponse } from '#generic/oauth.js';
import {
  assertOAuthChannel,
  type ChannelEnvironment,
  parseOAuthCallbackInput,
  resolveOAuthEndpointUrl,
  TIER1_OAUTH_SPECS,
  type Tier1AppConfigPayload,
} from '../core/tier1AuthConfig.js';
import { upsertChannelConnectionRow } from '../repo/operatorChannelRepo.js';
import {
  type ConsumedOAuthStateRow,
  consumeOAuthStateRow,
  updateConnectionMetaRow,
} from '../repo/tier1AuthRepo.js';
import { OAuthCredentialManager } from './oauthCredentialStore.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';
import type { CompleteChannelOAuthParams, CompleteChannelOAuthResult } from './tier1AuthTypes.js';
import { buildOAuthStateAad, type StoredPkcePayload, storedPkceSchema } from './tier1OAuthStart.js';
import { loadDecryptedAppCredentials } from './tier1PatAndApp.js';

export type { CompleteChannelOAuthParams, CompleteChannelOAuthResult };

export async function completeChannelOAuth(
  params: CompleteChannelOAuthParams,
): Promise<CompleteChannelOAuthResult> {
  const channel = assertOAuthChannel(params.channel);
  const { code, state } = parseOAuthCallbackInput(params);
  const oauthCtx = await consumeAndLoadOAuthContext(params, channel, state);
  const tokens = await runTokenExchange(channel, oauthCtx, code, params.fetchImpl);
  const environment = oauthCtx.consumed.environment;
  const saved = await storeOAuthTokens(
    params.pool,
    params.keyRing,
    { tenantId: params.tenantId, channel, environment },
    tokens,
  );
  return {
    connectionId: saved.connectionId,
    channel,
    environment,
    status: 'active',
    expiresAt: saved.expiresAt,
  };
}

function decryptPkceRow(
  keyRing: KeyRing,
  tenantId: string,
  stateHash: string,
  consumed: ConsumedOAuthStateRow,
): StoredPkcePayload {
  return decryptEnvelope(
    keyRing,
    buildOAuthStateAad(tenantId, stateHash),
    {
      encryptedPayload: Buffer.from(consumed.encrypted_pkce),
      wrappedDek: Buffer.from(consumed.wrapped_dek),
      keyVersion: consumed.key_version,
    },
    storedPkceSchema,
  );
}

async function consumeAndLoadOAuthContext(
  params: CompleteChannelOAuthParams,
  channel: 'ebay' | 'etsy',
  state: string,
) {
  const stateHash = sha256Hex(state);
  return withTenantTx(
    params.pool,
    params.tenantId,
    async (tx) => {
      const consumed = await consumeOAuthStateRow(tx, stateHash);
      if (consumed?.channel !== channel) {
        throw new ValidationError('OAuth state is invalid, expired, or already used');
      }
      const pkce = decryptPkceRow(params.keyRing, params.tenantId, stateHash, consumed);
      const savedApp = await loadDecryptedAppCredentials(tx, params.keyRing, {
        tenantId: params.tenantId,
        channel,
        environment: consumed.environment,
      });
      return { consumed, pkce, savedApp };
    },
    APP_TX_OPTIONS,
  );
}

async function runTokenExchange(
  channel: 'ebay' | 'etsy',
  ctx: {
    consumed: ConsumedOAuthStateRow;
    pkce: StoredPkcePayload;
    savedApp: Tier1AppConfigPayload | null;
  },
  code: string,
  fetchImpl?: typeof fetch,
): Promise<OAuth2TokenResponse> {
  const spec = TIER1_OAUTH_SPECS[channel];
  try {
    return await exchangeOAuth2AuthorizationCode({
      tokenEndpoint: resolveOAuthEndpointUrl(spec.tokenUrl, ctx.consumed.environment),
      clientId: ctx.savedApp?.clientId ?? ctx.pkce.clientId,
      clientSecret: ctx.savedApp?.clientSecret,
      authMethod: spec.tokenAuthMethod,
      code,
      redirectUri: ctx.consumed.callback_url,
      codeVerifier: ctx.pkce.codeVerifier,
      fetchImpl,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OAuth token exchange failed';
    throw new ValidationError(message, undefined, undefined, err);
  }
}

async function storeOAuthTokens(
  pool: DbPool,
  keyRing: KeyRing,
  target: { tenantId: string; channel: 'ebay' | 'etsy'; environment: ChannelEnvironment },
  tokens: OAuth2TokenResponse,
): Promise<{ connectionId: string; expiresAt: string }> {
  const expiresAt = addSeconds(new Date(), tokens.expiresInSeconds);
  const connectionId = await withTenantTx(
    pool,
    target.tenantId,
    async (tx) => {
      const id = await upsertChannelConnectionRow(tx, { ...target, executionMode: 'api' });
      await updateConnectionMetaRow(tx, { connectionId: id, status: 'active' });
      return id;
    },
    APP_TX_OPTIONS,
  );
  const scopes = tokens.scope ? tokens.scope.split(/\s+/).filter(Boolean) : undefined;
  const payload = {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresInSeconds: tokens.expiresInSeconds,
    scopes,
  };
  await new OAuthCredentialManager(pool, keyRing).storeCredentials({
    tenantId: target.tenantId,
    connectionId,
    authScheme: 'oauth2_pkce',
    payload,
    accessExpiresAt: expiresAt,
  });
  return { connectionId, expiresAt: expiresAt.toISOString() };
}
