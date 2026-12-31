import crypto from 'node:crypto';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';
import {
  type AdapterRemoteState,
  type ChannelAdapter,
  ConnectorPlatformError,
  type ListingMutationResult,
  type ListingPort,
} from '../types.js';
import { NOT_FOUND_REMOTE_STATE } from './httpClient.js';
import { jsonObject } from './wireTypes.js';

export interface ExternalWebhookAdapterConfig {
  channel: ChannelId;
  endpointUrl: string;
  signingSecret: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch | undefined;
}

const DEFAULT_CONNECTOR_TIMEOUT_MS = 15_000;
const MS_PER_SECOND = 1000;
const HTTP_NOT_FOUND = 404;

export function signConnectorPayload(
  secret: string,
  timestampSec: string,
  rawBody: string,
): string {
  const mac = crypto
    .createHmac('sha256', secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest('hex');
  return `sha256=${mac}`;
}

export async function postSignedConnectorEvent(
  config: ExternalWebhookAdapterConfig,
  action: string,
  data: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown>; latencyMs: number }> {
  const fetchFn = config.fetchImpl ?? globalThis.fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_CONNECTOR_TIMEOUT_MS;
  const timestamp = String(Math.floor(Date.now() / MS_PER_SECOND));
  const rawBody = JSON.stringify({ action, channel: config.channel, ...data });
  const signature = signConnectorPayload(config.signingSecret, timestamp, rawBody);
  const startedAt = Date.now();
  const res = await fetchFn(config.endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Resale-Event': `listing.${action}`,
      'X-Resale-Timestamp': timestamp,
      'X-Resale-Signature-256': signature,
    },
    body: rawBody,
    signal: AbortSignal.timeout(timeoutMs),
  });
  // WHY: a connector may answer with an empty or non-JSON body; the status code still decides the result.
  const body = jsonObject.parse(await res.json().catch(() => ({})));
  return { ok: res.ok, status: res.status, body, latencyMs: Date.now() - startedAt };
}

async function runConnectorMutation(
  config: ExternalWebhookAdapterConfig,
  action: string,
  data: Record<string, unknown>,
): Promise<ListingMutationResult> {
  const res = await postSignedConnectorEvent(config, action, data);
  if (res.status === HTTP_NOT_FOUND || res.body['reason'] === 'not_found') {
    return { ok: false, reason: 'not_found' };
  }
  if (!res.ok) {
    throw new ConnectorPlatformError(
      config.channel,
      `CONNECTOR_HTTP_${res.status}`,
      `External connector failed ${action} with HTTP ${res.status}`,
    );
  }
  return { ok: true };
}

function parseRemoteStateResponse(
  channel: ChannelId,
  res: { ok: boolean; status: number; body: Record<string, unknown> },
): AdapterRemoteState {
  if (res.status === HTTP_NOT_FOUND || res.body['exists'] === false) {
    return { ...NOT_FOUND_REMOTE_STATE };
  }
  if (!res.ok) {
    throw new ConnectorPlatformError(
      channel,
      `CONNECTOR_HTTP_${res.status}`,
      `External connector get_remote_state failed (HTTP ${res.status})`,
    );
  }
  const rawStatus = res.body['status'];
  const status =
    rawStatus === 'active' || rawStatus === 'paused' || rawStatus === 'sold' ? rawStatus : 'ended';
  const priceCents = typeof res.body['priceCents'] === 'number' ? res.body['priceCents'] : null;
  return { exists: true, status, priceCents };
}

function buildConnectorListingPort(config: ExternalWebhookAdapterConfig): ListingPort {
  return {
    async createListing(_token, payload, options) {
      const res = await postSignedConnectorEvent(config, 'create_listing', { payload, options });
      const externalListingId = res.body['externalListingId'];
      if (!res.ok || typeof externalListingId !== 'string' || !externalListingId.trim()) {
        throw new ConnectorPlatformError(
          config.channel,
          'CONNECTOR_CREATE_FAILED',
          `External connector create_listing failed (HTTP ${res.status})`,
        );
      }
      const externalUrl =
        typeof res.body['externalUrl'] === 'string' ? res.body['externalUrl'] : undefined;
      return { externalListingId, externalUrl };
    },
    updateListing: (_t, externalListingId, patch) =>
      runConnectorMutation(config, 'update_listing', { externalListingId, patch }),
    pauseListing: (_t, externalListingId) =>
      runConnectorMutation(config, 'pause_listing', { externalListingId }),
    resumeListing: (_t, externalListingId) =>
      runConnectorMutation(config, 'resume_listing', { externalListingId }),
    delist: (_t, externalListingId) =>
      runConnectorMutation(config, 'delist', { externalListingId }),
    async getRemoteState(_t, externalListingId): Promise<AdapterRemoteState> {
      const res = await postSignedConnectorEvent(config, 'get_remote_state', { externalListingId });
      return parseRemoteStateResponse(config.channel, res);
    },
  };
}

/**
 * Standards-based HMAC-SHA256 signed outbound webhook adapter implementing `ChannelAdapter`.
 * Enables operators to integrate official partner bridges, ERP hooks, or workflow engines (n8n).
 */
export function createExternalWebhookAdapter(config: ExternalWebhookAdapterConfig): ChannelAdapter {
  return {
    capabilities: CHANNEL_CATALOG[config.channel],
    listingPort: buildConnectorListingPort(config),
  };
}
