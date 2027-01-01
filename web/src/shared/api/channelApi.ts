import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from './request';
import {
  appCredentialsSchema,
  channelsSchema,
  connectionTestSchema,
  connectorDeletedSchema,
  connectorPingSchema,
  connectorSavedSchema,
  consentSchema,
  oauthCompleteSchema,
  oauthStartSchema,
  patSchema,
} from './channelTypes';

export const channelApi = {
  listChannels: () => apiRequest('/api/channels', channelsSchema),
  setChannelConsent: (channel: string, enabled: boolean) =>
    apiRequest(`/api/channels/${encodeURIComponent(channel)}/consent`, consentSchema, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),
  connectChannelPat: (
    channel: string,
    body: { token: string; environment?: string; userAgent?: string },
  ) =>
    apiRequest(
      `/api/channels/${encodeURIComponent(channel)}/pat`, patSchema,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  saveChannelAppCredentials: (
    channel: string,
    body: {
      environment?: string;
      clientId: string;
      clientSecret?: string;
      ruName?: string;
      shopId?: string;
    },
  ) =>
    apiRequest(
      `/api/channels/${encodeURIComponent(channel)}/app-credentials`, appCredentialsSchema,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  startChannelOAuth: (channel: string, body: { environment?: string } = {}) =>
    apiRequest(
      `/api/channels/${encodeURIComponent(channel)}/oauth/start`, oauthStartSchema,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  completeChannelOAuth: (
    channel: string,
    body: { code?: string; state?: string; callbackUrl?: string },
  ) =>
    apiRequest(
      `/api/channels/${encodeURIComponent(channel)}/oauth/complete`, oauthCompleteSchema,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  testChannelConnection: (channel: string, body: { environment?: string } = {}) =>
    apiRequest(`/api/channels/${encodeURIComponent(channel)}/test`, connectionTestSchema, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  saveExternalConnector: (
    channel: string,
    body: { endpointUrl: string; signingSecret: string; timeoutMs?: number },
  ) =>
    apiRequest(
      `/api/channels/${encodeURIComponent(channel)}/connector`, connectorSavedSchema,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  deleteExternalConnector: (channel: string) =>
    apiRequest(
      `/api/channels/${encodeURIComponent(channel)}/connector`, connectorDeletedSchema,
      { method: 'DELETE' },
    ),
  testExternalConnector: (channel: string) =>
    apiRequest(
      `/api/channels/${encodeURIComponent(channel)}/connector/test`, connectorPingSchema,
      { method: 'POST' },
    ),
};

export const getChannelsQueryOptions = () =>
  queryOptions({ queryKey: ['channels'], queryFn: channelApi.listChannels });
