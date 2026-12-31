import { z } from 'zod';
import type { ChannelId } from '#product/coreTypes.js';
import {
  byteaColumn,
  channelIdColumn,
  environmentColumn,
  jsonObjectColumn,
} from '#product/dbRows.js';
import type { ChannelEnvironment } from '../core/tier1AuthConfig.js';
import type { CredentialEnvelopeRow } from './credentialRepo.js';
import { credentialEnvelopeRow } from './credentialRepo.js';

export const storedAppCredentialsRow = z.object({
  ...credentialEnvelopeRow.shape,
  channel: channelIdColumn,
  environment: environmentColumn,
  updated_at: z.string(),
}) satisfies z.ZodType<StoredAppCredentialsRow>;
export interface StoredAppCredentialsRow extends CredentialEnvelopeRow {
  channel: ChannelId;
  environment: ChannelEnvironment;
  updated_at: string;
}

export const consumedOAuthStateRow = z.object({
  channel: channelIdColumn,
  environment: environmentColumn,
  callback_url: z.string(),
  encrypted_pkce: byteaColumn,
  wrapped_dek: byteaColumn,
  key_version: z.number().int(),
}) satisfies z.ZodType<ConsumedOAuthStateRow>;
export interface ConsumedOAuthStateRow {
  channel: ChannelId;
  environment: ChannelEnvironment;
  callback_url: string;
  encrypted_pkce: Uint8Array;
  wrapped_dek: Uint8Array;
  key_version: number;
}

export const channelConnectionLookupRow = z.object({
  id: z.string(),
  channel: channelIdColumn,
  environment: environmentColumn,
  status: z.enum(['active', 'paused', 'action_required', 'disconnected']),
  metadata_json: jsonObjectColumn,
}) satisfies z.ZodType<ChannelConnectionLookupRow>;
export interface ChannelConnectionLookupRow {
  id: string;
  channel: ChannelId;
  environment: ChannelEnvironment;
  status: string;
  metadata_json: Record<string, unknown>;
}

export const channelOnlyRow = z.object({ channel: channelIdColumn });
