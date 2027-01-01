import type { DbClient } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { createPkcePair, generateOpaqueToken } from '#generic/security/crypto.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId, ExecutionMode } from '#product/coreTypes.js';
import {
  type ChannelConnectionSummaryRow,
  listChannelConnectionRows,
  listQueuedInboundWebhookRows,
  markInboundWebhookStatusRow,
  type QueuedInboundWebhookRow,
  queryDegradedChannelCount,
  setActiveConsentRow,
  upsertChannelConnectionRow,
} from '../repo/operatorChannelRepo.js';

export type { ChannelConnectionSummaryRow, QueuedInboundWebhookRow };

/** Execution mode for new listings: automated only on active, consented connections. */
export async function resolveListingExecutionModes(
  tx: DbClient,
): Promise<Partial<Record<ChannelId, ExecutionMode>>> {
  const rows = await listChannelConnectionRows(tx);
  const modes: Partial<Record<ChannelId, ExecutionMode>> = {};
  for (const row of rows) {
    if (row.status === 'active' && row.execution_mode === 'automated' && row.has_active_consent) {
      modes[row.channel] = 'automated';
    }
  }
  return modes;
}

const DEFAULT_WEBHOOK_BATCH = 20;
const DEFAULT_DISCLOSURE_VERSION = 'v1-operator-consent';
const OAUTH_STATE_BYTES = 16;

const TIER1_AUTHORIZE_URLS: Readonly<Partial<Record<ChannelId, string>>> = {
  ebay: 'https://auth.ebay.com/oauth2/authorize',
  reverb: 'https://reverb.com/oauth/authorize',
  etsy: 'https://www.etsy.com/oauth/connect',
  discogs: 'https://www.discogs.com/oauth/authorize',
};

export function listChannelConnections(tx: DbClient): Promise<ChannelConnectionSummaryRow[]> {
  return listChannelConnectionRows(tx);
}

export async function setChannelAutomationConsent(
  tx: DbClient,
  params: { channel: ChannelId; enabled: boolean; disclosureVersion?: string | undefined },
): Promise<{ connectionId: string; channel: ChannelId; enabled: boolean }> {
  const catalog = CHANNEL_CATALOG[params.channel];
  const connectionId = await upsertChannelConnectionRow(tx, {
    channel: params.channel,
    executionMode: params.enabled ? 'automated' : catalog.defaultMode,
  });
  await setActiveConsentRow(
    tx,
    connectionId,
    params.enabled,
    params.disclosureVersion ?? DEFAULT_DISCLOSURE_VERSION,
  );
  return { connectionId, channel: params.channel, enabled: params.enabled };
}

export async function startChannelOAuthConnect(params: {
  channel: ChannelId;
  callbackUrl: string;
  clientId?: string | undefined;
}): Promise<{ channel: ChannelId; authorizeUrl: string; state: string; codeChallenge: string }> {
  const baseAuthUrl = TIER1_AUTHORIZE_URLS[params.channel];
  if (!baseAuthUrl) {
    throw new ValidationError(`Channel ${params.channel} does not support Tier-1 OAuth connect`);
  }
  const { codeChallenge } = await createPkcePair();
  const state = generateOpaqueToken(OAUTH_STATE_BYTES);
  const url = new URL(baseAuthUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', params.callbackUrl);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  if (params.clientId) url.searchParams.set('client_id', params.clientId);
  return { channel: params.channel, authorizeUrl: url.toString(), state, codeChallenge };
}

export function listQueuedInboundWebhooks(
  tx: DbClient,
  limit = DEFAULT_WEBHOOK_BATCH,
): Promise<QueuedInboundWebhookRow[]> {
  return listQueuedInboundWebhookRows(tx, limit);
}

export function markInboundWebhookStatus(
  tx: DbClient,
  webhookId: number,
  status: 'processed' | 'ignored' | 'dead_letter',
): Promise<void> {
  return markInboundWebhookStatusRow(tx, webhookId, status);
}

export function getDegradedChannelCount(tx: DbClient): Promise<number> {
  return queryDegradedChannelCount(tx);
}
