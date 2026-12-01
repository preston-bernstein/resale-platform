import { z } from 'zod';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';

const channelIdSchema = z
  .string()
  .refine((c): c is ChannelId => Object.hasOwn(CHANNEL_CATALOG, c), 'Unknown channel');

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
    'Lists all marketplace catalog entries merged with live connection status, circuit breaker state, and consent flags.',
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

export const START_OAUTH_SCHEMA = {
  operationId: 'startChannelOAuth',
  tags: ['Channels'],
  description: 'Generates a PKCE S256 challenge and marketplace OAuth2 authorization URL.',
  params: z.object({ channel: channelIdSchema }),
  body: z
    .object({
      callbackUrl: z.string().url().optional(),
      clientId: z.string().trim().min(1).optional(),
    })
    .optional(),
};
