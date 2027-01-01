import { z } from 'zod';
import { type DbClient, type DbPool, withTenantTx } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { parseHttpUrl } from '#generic/http/httpClient.js';
import { decryptEnvelope, encryptEnvelope, type KeyRing } from '#generic/security/crypto.js';
import type { ChannelId } from '#product/coreTypes.js';
import {
  deleteExternalConnectorRow,
  type ExternalConnectorSummary,
  listExternalConnectorRows,
  type StoredExternalConnectorRow,
  upsertExternalConnectorRow,
} from '../repo/externalConnectorRepo.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';

export type { ExternalConnectorSummary };

const DEFAULT_TIMEOUT_MS = 15_000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 60_000;
const MIN_SECRET_LEN = 8;

const connectorSecretSchema: z.ZodType<ConnectorSecretPayload> = z.object({
  signingSecret: z.string(),
});

export interface ConnectorSecretPayload {
  signingSecret: string;
}

export interface SaveExternalConnectorParams {
  pool: DbPool;
  keyRing: KeyRing;
  tenantId: string;
  channel: ChannelId;
  endpointUrl: string;
  signingSecret: string;
  timeoutMs?: number | undefined;
  isEnabled?: boolean | undefined;
}

export interface SaveExternalConnectorResult {
  channel: ChannelId;
  endpointUrl: string;
  timeoutMs: number;
  isEnabled: boolean;
  hasSigningSecret: true;
}

const buildConnectorAad = (tenantId: string, channel: ChannelId) =>
  `${tenantId}:connector:${channel}`;

export function decryptConnectorSecret(
  keyRing: KeyRing,
  tenantId: string,
  row: StoredExternalConnectorRow,
): ConnectorSecretPayload {
  return decryptEnvelope(
    keyRing,
    buildConnectorAad(tenantId, row.channel),
    {
      encryptedPayload: Buffer.from(row.encrypted_secret),
      wrappedDek: Buffer.from(row.wrapped_dek),
      keyVersion: row.key_version,
    },
    connectorSecretSchema,
  );
}

function assertValidEndpointUrl(raw: string): string {
  const trimmed = raw.trim();
  const parsed = parseHttpUrl(trimmed);
  if (!parsed) {
    throw new ValidationError('endpointUrl must be a valid http or https URL');
  }
  if (!parsed.isHttp) {
    throw new ValidationError('endpointUrl must use http or https protocol');
  }
  return trimmed;
}

export function listExternalConnectorSummaries(tx: DbClient): Promise<ExternalConnectorSummary[]> {
  return listExternalConnectorRows(tx);
}

export async function saveExternalConnector(
  params: SaveExternalConnectorParams,
): Promise<SaveExternalConnectorResult> {
  const endpointUrl = assertValidEndpointUrl(params.endpointUrl);
  const signingSecret = params.signingSecret.trim();
  if (signingSecret.length < MIN_SECRET_LEN) {
    throw new ValidationError(`signingSecret must be at least ${MIN_SECRET_LEN} characters`);
  }
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isInteger(timeoutMs) || timeoutMs < MIN_TIMEOUT_MS || timeoutMs > MAX_TIMEOUT_MS) {
    throw new ValidationError(`timeoutMs must be between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS}`);
  }
  const isEnabled = params.isEnabled ?? true;
  const envelope = encryptEnvelope(
    params.keyRing,
    buildConnectorAad(params.tenantId, params.channel),
    {
      signingSecret,
    } satisfies ConnectorSecretPayload,
  );
  await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) =>
      upsertExternalConnectorRow(tx, {
        channel: params.channel,
        endpointUrl,
        envelope,
        timeoutMs,
        isEnabled,
      }),
    APP_TX_OPTIONS,
  );
  return { channel: params.channel, endpointUrl, timeoutMs, isEnabled, hasSigningSecret: true };
}

export async function deleteExternalConnector(params: {
  pool: DbPool;
  tenantId: string;
  channel: ChannelId;
}): Promise<{ channel: ChannelId; deleted: boolean }> {
  const deleted = await withTenantTx(
    params.pool,
    params.tenantId,
    (tx) => deleteExternalConnectorRow(tx, params.channel),
    APP_TX_OPTIONS,
  );
  return { channel: params.channel, deleted };
}
