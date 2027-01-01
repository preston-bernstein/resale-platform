/** Channel connection reply shapes. */
import { z } from 'zod';

const connectorSchema = z.object({
  channel: z.string(),
  endpointUrl: z.string(),
  timeoutMs: z.number(),
  isEnabled: z.boolean(),
  updatedAt: z.string(),
});

const connectionSchema = z.object({
  id: z.string(),
  environment: z.string().optional(),
  status: z.string(),
  execution_mode: z.string(),
  external_account_id: z.string().nullable().optional(),
  circuit_state: z.string(),
  consecutive_failures: z.number(),
  has_active_consent: z.boolean(),
  has_credentials: z.boolean().optional(),
  last_error: z.string().nullable(),
});

const channelSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  tier: z.number(),
  defaultMode: z.string(),
  bindingMode: z.string(),
  authMethod: z.enum(['pat', 'oauth2_pkce', 'assisted']),
  hasAppCredentials: z.boolean(),
  hasCredentials: z.boolean(),
  externalConnector: connectorSchema.nullable().optional(),
  /** Present for marketplaces the browser service can operate. */
  automation: z.object({ dryRun: z.boolean() }).nullable().optional(),
  connection: connectionSchema.nullable(),
});
export type ChannelSummary = z.infer<typeof channelSchema>;

export const channelsSchema = z.object({ channels: z.array(channelSchema) });
export const consentSchema = z.object({ enabled: z.boolean() });
export const patSchema = z.object({ connectionId: z.string(), channel: z.string(), authScheme: z.literal('pat') });
export const appCredentialsSchema = z.object({ channel: z.string(), configured: z.literal(true) });
export const oauthStartSchema = z.object({ authorizeUrl: z.url(), state: z.string() });
export const oauthCompleteSchema = z.object({
  connectionId: z.string(),
  channel: z.string(),
  status: z.string(),
});
export const connectionTestSchema = z.object({
  ok: z.boolean(),
  channel: z.string(),
  environment: z.string(),
  httpStatus: z.number().nullable(),
  accountLabel: z.string().nullable(),
  error: z.string().nullable(),
  latencyMs: z.number(),
});
export type ChannelTestResult = z.infer<typeof connectionTestSchema>;
export const connectorSavedSchema = z.object({ channel: z.string(), endpointUrl: z.string() });
export const connectorDeletedSchema = z.object({ channel: z.string(), deleted: z.boolean() });
export const connectorPingSchema = z.object({
  ok: z.boolean(),
  httpStatus: z.number().nullable(),
  latencyMs: z.number(),
  error: z.string().nullable(),
});
export const saleEmailSchema = z.object({ status: z.string(), matchedItemId: z.string().optional() });
