import { type DbPool, withTenantTx } from '#generic/db.js';
import { NotFoundError } from '#generic/errors.js';
import type { KeyRing } from '#generic/security/crypto.js';
import type { ChannelId } from '#product/coreTypes.js';
import {
  createExternalWebhookAdapter,
  type ExternalWebhookAdapterConfig,
  postSignedConnectorEvent,
} from '../adapters/webhookConnector.js';
import { findExternalConnectorRow } from '../repo/externalConnectorRepo.js';
import type { ChannelAdapter } from '../types.js';
import { decryptConnectorSecret } from './externalConnectors.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';

export interface ExternalConnectorTestResult {
  ok: boolean;
  channel: ChannelId;
  httpStatus: number | null;
  latencyMs: number;
  error: string | null;
}

export interface ConnectorLookupParams {
  pool: DbPool;
  keyRing: KeyRing;
  tenantId: string;
  channel: ChannelId;
  fetchImpl?: typeof fetch | undefined;
}

export async function loadExternalWebhookAdapter(
  params: ConnectorLookupParams,
): Promise<ChannelAdapter | null> {
  const cfg = await resolveConnectorConfig(params, true);
  return cfg ? createExternalWebhookAdapter(cfg) : null;
}

export async function testExternalConnector(
  params: ConnectorLookupParams,
): Promise<ExternalConnectorTestResult> {
  const cfg = await resolveConnectorConfig(params, false);
  if (!cfg) throw new NotFoundError('ExternalConnector', params.channel, 'CONNECTOR_NOT_FOUND');
  const startedAt = Date.now();
  try {
    const res = await postSignedConnectorEvent(cfg, 'ping', {});
    return {
      ok: res.ok,
      channel: params.channel,
      httpStatus: res.status,
      latencyMs: res.latencyMs,
      error: res.ok ? null : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      channel: params.channel,
      httpStatus: null,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function resolveConnectorConfig(
  params: ConnectorLookupParams,
  requireEnabled: boolean,
): Promise<ExternalWebhookAdapterConfig | null> {
  const row = await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) => findExternalConnectorRow(tx, params.channel),
    APP_TX_OPTIONS,
  );
  if (!row || (requireEnabled && !row.is_enabled)) return null;
  const { signingSecret } = decryptConnectorSecret(params.keyRing, params.tenantId, row);
  return {
    channel: params.channel,
    endpointUrl: row.endpoint_url,
    signingSecret,
    timeoutMs: row.timeout_ms,
    fetchImpl: params.fetchImpl,
  };
}
