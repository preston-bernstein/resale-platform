import { type DbPool, withTenantTx } from '#generic/db.js';
import { NotFoundError, ValidationError } from '#generic/errors.js';
import { createOAuth2RefreshFn } from '#generic/security/oauth.js';
import { runHttpProbe } from '../adapters/tier1HttpProbe.js';
import {
  type ChannelEnvironment,
  isTier1Channel,
  resolveOAuthEndpointUrl,
  TIER1_OAUTH_SPECS,
  type Tier1AppConfigPayload,
  type Tier1ChannelId,
} from '../core/tier1AuthConfig.js';
import { asNonEmptyStr, buildTier1ProbeSpec, type ProbeOutcome } from '../core/tier1ProbeSpecs.js';
import { findChannelConnectionRow, updateConnectionMetaRow } from '../repo/tier1AuthRepo.js';
import { recordCircuitFailure, recordCircuitSuccess } from './circuitBreaker.js';
import { OAuthCredentialManager } from './oauthCredentialStore.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';
import type { ChannelConnectionTestResult, TestChannelConnectionParams } from './tier1AuthTypes.js';
import { loadDecryptedAppCredentials } from './tier1PatAndApp.js';

export type { ChannelConnectionTestResult, TestChannelConnectionParams };

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

export async function testChannelConnection(
  params: TestChannelConnectionParams,
): Promise<ChannelConnectionTestResult> {
  if (!isTier1Channel(params.channel)) {
    throw new ValidationError(
      `Channel ${params.channel} does not support live API connection tests`,
    );
  }
  const channel = params.channel;
  const { conn, appConfig } = await loadConnectionForProbe(params, channel);
  const token = await new OAuthCredentialManager(params.pool, params.keyRing).getValidAccessToken({
    tenantId: params.tenantId,
    connectionId: conn.id,
    channel,
    refreshFn: buildOptionalRefreshFn(channel, conn.environment, appConfig, params.fetchImpl),
  });
  const probe = buildTier1ProbeSpec({
    channel,
    environment: conn.environment,
    token,
    appConfig,
    userAgent: asNonEmptyStr(conn.metadata_json['userAgent']) ?? undefined,
  });
  const outcome = await runHttpProbe(probe, params.fetchImpl);
  await persistProbeOutcome(params.pool, params.tenantId, conn.id, outcome);
  return {
    ok: outcome.ok,
    channel,
    environment: conn.environment,
    httpStatus: outcome.httpStatus,
    accountLabel: outcome.label,
    error: outcome.error,
    latencyMs: outcome.latencyMs,
  };
}

function buildOptionalRefreshFn(
  channel: Tier1ChannelId,
  environment: ChannelEnvironment,
  appConfig: Tier1AppConfigPayload | null,
  fetchImpl?: typeof fetch,
) {
  if ((channel !== 'ebay' && channel !== 'etsy') || !appConfig) return;
  const spec = TIER1_OAUTH_SPECS[channel];
  const tokenEndpoint = resolveOAuthEndpointUrl(spec.tokenUrl, environment);
  return createOAuth2RefreshFn({
    issuer: new URL(tokenEndpoint).origin,
    tokenEndpoint,
    clientId: appConfig.clientId,
    clientSecret: appConfig.clientSecret,
    authMethod: spec.tokenAuthMethod,
    fetchImpl,
  });
}

async function persistProbeOutcome(
  pool: DbPool,
  tenantId: string,
  connectionId: string,
  outcome: ProbeOutcome,
): Promise<void> {
  await withTenantTx(
    pool,
    tenantId,
    async (tx) => {
      if (outcome.ok) {
        await recordCircuitSuccess(tx, connectionId);
        await updateConnectionMetaRow(tx, {
          connectionId,
          status: 'active',
          externalAccountId: outcome.label,
        });
        return;
      }
      await recordCircuitFailure(tx, connectionId, outcome.error ?? 'Connection probe failed');
      if (outcome.httpStatus === HTTP_UNAUTHORIZED || outcome.httpStatus === HTTP_FORBIDDEN) {
        await updateConnectionMetaRow(tx, { connectionId, status: 'action_required' });
      }
    },
    APP_TX_OPTIONS,
  );
}

async function loadConnectionForProbe(
  params: TestChannelConnectionParams,
  channel: Tier1ChannelId,
) {
  return withTenantTx(
    params.pool,
    params.tenantId,
    async (tx) => {
      const conn = await findChannelConnectionRow(tx, channel, params.environment);
      if (!conn) throw new NotFoundError('ChannelConnection', channel, 'CONNECTION_NOT_FOUND');
      const appConfig = await loadDecryptedAppCredentials(tx, params.keyRing, {
        tenantId: params.tenantId,
        channel,
        environment: conn.environment,
      });
      return { conn, appConfig };
    },
    APP_TX_OPTIONS,
  );
}
