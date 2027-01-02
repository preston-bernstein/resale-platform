import { z } from 'zod';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';

export const channelIdSchema = z
  .string()
  .refine((c): c is ChannelId => Object.hasOwn(CHANNEL_CATALOG, c), 'Unknown channel');

const environmentSchema = z.enum(['production', 'sandbox', 'draft_only']);
const MIN_CONNECTOR_SECRET_LEN = 8;
const MIN_CONNECTOR_TIMEOUT_MS = 1000;
const MAX_CONNECTOR_TIMEOUT_MS = 60_000;

export const DASHBOARD_SCHEMA = {
  operationId: 'getOperatorDashboard',
  tags: ['Dashboard'],
  description:
    'Returns urgent action queue counts across listings, negotiation, reservations, and channel health.',
};

export const LIST_CHANNELS_SCHEMA = {
  operationId: 'listChannels',
  tags: ['Channels'],
  description:
    'Lists all marketplace catalog entries merged with live connection status, auth method, BYO app status, and consent flags.',
};

export const SET_CONSENT_SCHEMA = {
  operationId: 'setChannelAutomationConsent',
  tags: ['Channels'],
  description: 'Grants or revokes explicit operator consent for Tier-2 channel automation.',
  params: z.object({ channel: channelIdSchema }),
  body: z.object({
    enabled: z.boolean(),
    disclosureVersion: z.string().trim().min(1).optional(),
  }),
};

export const CONNECT_PAT_SCHEMA = {
  operationId: 'connectChannelPat',
  tags: ['Channels'],
  description:
    'Encrypts and stores a Personal Access Token for PAT-enabled Tier-1 channels (Reverb, Discogs).',
  params: z.object({ channel: channelIdSchema }),
  body: z.object({
    token: z.string().trim().min(1),
    environment: environmentSchema.optional(),
    userAgent: z.string().trim().min(1).optional(),
  }),
};

export const SAVE_APP_CREDENTIALS_SCHEMA = {
  operationId: 'saveChannelAppCredentials',
  tags: ['Channels'],
  description:
    'Encrypts and stores Bring-Your-Own OAuth2 app credentials (client ID, secret, RuName, shop ID) for eBay or Etsy.',
  params: z.object({ channel: channelIdSchema }),
  body: z.object({
    environment: environmentSchema.optional(),
    clientId: z.string().trim().min(1),
    clientSecret: z.string().trim().min(1).optional(),
    ruName: z.string().trim().min(1).optional(),
    shopId: z.string().trim().min(1).optional(),
    scopes: z.string().trim().min(1).optional(),
  }),
};

export const START_OAUTH_SCHEMA = {
  operationId: 'startChannelOAuth',
  tags: ['Channels'],
  description:
    'Generates and persists a single-use PKCE S256 state and marketplace OAuth2 authorize URL.',
  params: z.object({ channel: channelIdSchema }),
  body: z
    .object({
      environment: environmentSchema.optional(),
      callbackUrl: z.string().url().optional(),
      clientId: z.string().trim().min(1).optional(),
    })
    .optional(),
};

export const COMPLETE_OAUTH_SCHEMA = {
  operationId: 'completeChannelOAuth',
  tags: ['Channels'],
  description:
    'Exchanges an OAuth2 authorization code (or pasted redirect callback URL) using the persisted PKCE verifier.',
  params: z.object({ channel: channelIdSchema }),
  body: z.object({
    code: z.string().trim().min(1).optional(),
    state: z.string().trim().min(1).optional(),
    callbackUrl: z.string().trim().min(1).optional(),
  }),
};

export const OAUTH_CALLBACK_SCHEMA = {
  operationId: 'handleChannelOAuthCallback',
  tags: ['Channels'],
  description:
    'Handles marketplace OAuth2 redirect callbacks and persists encrypted seller tokens.',
  params: z.object({ channel: channelIdSchema }),
  querystring: z.object({
    code: z.string().optional(),
    state: z.string().optional(),
    error: z.string().optional(),
    error_description: z.string().optional(),
  }),
};

export const TEST_CONNECTION_SCHEMA = {
  operationId: 'testChannelConnection',
  tags: ['Channels'],
  description: 'Runs a lightweight read-only marketplace API probe to verify stored credentials.',
  params: z.object({ channel: channelIdSchema }),
  body: z
    .object({
      environment: environmentSchema.optional(),
    })
    .optional(),
};

export const SAVE_CONNECTOR_SCHEMA = {
  operationId: 'saveExternalConnector',
  tags: ['Channels'],
  description:
    'Encrypts and saves an HMAC-SHA256 signed outbound webhook connector endpoint for a channel.',
  params: z.object({ channel: channelIdSchema }),
  body: z.object({
    endpointUrl: z.string().url(),
    signingSecret: z.string().trim().min(MIN_CONNECTOR_SECRET_LEN),
    timeoutMs: z
      .number()
      .int()
      .min(MIN_CONNECTOR_TIMEOUT_MS)
      .max(MAX_CONNECTOR_TIMEOUT_MS)
      .optional(),
    isEnabled: z.boolean().optional(),
  }),
};

export const DELETE_CONNECTOR_SCHEMA = {
  operationId: 'deleteExternalConnector',
  tags: ['Channels'],
  description: 'Removes a configured outbound webhook connector for a channel.',
  params: z.object({ channel: channelIdSchema }),
};

export const TEST_CONNECTOR_SCHEMA = {
  operationId: 'testExternalConnector',
  tags: ['Channels'],
  description: 'Sends an HMAC-SHA256 signed ping event to verify an external webhook connector.',
  params: z.object({ channel: channelIdSchema }),
};
