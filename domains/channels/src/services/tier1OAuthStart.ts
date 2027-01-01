import { addSeconds } from 'date-fns';
import { z } from 'zod';
import { withTenantTx } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import {
  createPkcePair,
  encryptEnvelope,
  generateOpaqueToken,
  sha256Hex,
} from '#generic/security/crypto.js';
import { withTenantTx } from '#generic/db.js';
import { unwrap, ValidationError } from '#generic/errors.js';
import {
  assertOAuthChannel,
  type ChannelEnvironment,
  resolveOAuthEndpointUrl,
  TIER1_OAUTH_SPECS,
  type Tier1AppConfigPayload,
} from '../core/tier1AuthConfig.js';
import { insertOAuthStateRow } from '../repo/tier1AuthRepo.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';
import type { StartPersistedOAuthParams, StartPersistedOAuthResult } from './tier1AuthTypes.js';
import { loadDecryptedAppCredentials } from './tier1PatAndApp.js';

export type { StartPersistedOAuthParams, StartPersistedOAuthResult };

const OAUTH_STATE_BYTES = 16;
const OAUTH_STATE_TTL_SECONDS = 600;

export const storedPkceSchema: z.ZodType<StoredPkcePayload> = z.object({
  codeVerifier: z.string(),
  clientId: z.string(),
});

export interface StoredPkcePayload {
  codeVerifier: string;
  clientId: string;
}

export const buildOAuthStateAad = (tenantId: string, stateHash: string) =>
  `${tenantId}:oauth_state:${stateHash}`;

export async function startPersistedOAuthConnect(
  params: StartPersistedOAuthParams,
): Promise<StartPersistedOAuthResult> {
  const channel = unwrap(assertOAuthChannel(params.channel));
  const environment = params.environment ?? 'production';
  const saved = await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) =>
      loadDecryptedAppCredentials(tx, params.keyRing, {
        tenantId: params.tenantId,
        channel,
        environment,
      }),
    APP_TX_OPTIONS,
  );
  const resolved = resolveStartParameters(channel, saved, params);
  const { state, codeChallenge, expiresAt } = await persistPkceState(
    params,
    channel,
    environment,
    resolved,
  );
  const authorizeUrl = buildAuthorizeUrl({
    channel,
    environment,
    ...resolved,
    state,
    codeChallenge,
  });
  return { channel, environment, authorizeUrl, state, codeChallenge, expiresAt };
}

function resolveStartParameters(
  channel: 'ebay' | 'etsy',
  saved: Tier1AppConfigPayload | null,
  fallback: { callbackUrl: string; clientId?: string | undefined },
): { clientId: string; redirectUri: string; scope: string } {
  const spec = TIER1_OAUTH_SPECS[channel];
  const clientId = saved?.clientId ?? fallback.clientId?.trim();
  if (!clientId) {
    throw new ValidationError(`Configure ${channel} BYO app credentials before starting OAuth`);
  }
  const redirectUri = spec.usesRuNameAsRedirect
    ? (saved?.ruName ?? fallback.callbackUrl)
    : fallback.callbackUrl;
  return { clientId, redirectUri, scope: saved?.scopes ?? spec.defaultScopes };
}

function buildAuthorizeUrl(params: {
  channel: 'ebay' | 'etsy';
  environment: ChannelEnvironment;
  clientId: string;
  redirectUri: string;
  scope: string;
  state: string;
  codeChallenge: string;
}): string {
  const baseUrl = resolveOAuthEndpointUrl(
    TIER1_OAUTH_SPECS[params.channel].authorizeUrl,
    params.environment,
  );
  const url = new URL(baseUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('scope', params.scope);
  url.searchParams.set('state', params.state);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

async function persistPkceState(
  params: StartPersistedOAuthParams,
  channel: 'ebay' | 'etsy',
  environment: ChannelEnvironment,
  resolved: { clientId: string; redirectUri: string },
): Promise<{ state: string; codeChallenge: string; expiresAt: string }> {
  const { codeVerifier, codeChallenge } = await createPkcePair();
  const state = generateOpaqueToken(OAUTH_STATE_BYTES);
  const stateHash = sha256Hex(state);
  const expiresAt = addSeconds(new Date(), OAUTH_STATE_TTL_SECONDS).toISOString();
  const envelope = encryptEnvelope(params.keyRing, buildOAuthStateAad(params.tenantId, stateHash), {
    codeVerifier,
    clientId: resolved.clientId,
  } satisfies StoredPkcePayload);
  await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) =>
      insertOAuthStateRow(tx, {
        stateHash,
        channel,
        environment,
        callbackUrl: resolved.redirectUri,
        envelope,
        expiresAtIso: expiresAt,
      }),
    APP_TX_OPTIONS,
  );
  return { state, codeChallenge, expiresAt };
}
