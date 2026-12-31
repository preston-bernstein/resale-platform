import { apiRequest } from './request';
import type { ChannelSummary, ChannelTestResult } from './types';

export const channelApi = {
  listChannels: () => apiRequest<{ channels: ChannelSummary[] }>('/api/channels'),
  setChannelConsent: (channel: string, enabled: boolean) =>
    apiRequest<{ enabled: boolean }>(`/api/channels/${encodeURIComponent(channel)}/consent`, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),
  connectChannelPat: (
    channel: string,
    body: { token: string; environment?: string; userAgent?: string },
  ) =>
    apiRequest<{ connectionId: string; channel: string; authScheme: 'pat' }>(
      `/api/channels/${encodeURIComponent(channel)}/pat`,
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
    apiRequest<{ channel: string; configured: true }>(
      `/api/channels/${encodeURIComponent(channel)}/app-credentials`,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  startChannelOAuth: (channel: string, body: { environment?: string } = {}) =>
    apiRequest<{ authorizeUrl: string; state: string }>(
      `/api/channels/${encodeURIComponent(channel)}/oauth/start`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  completeChannelOAuth: (
    channel: string,
    body: { code?: string; state?: string; callbackUrl?: string },
  ) =>
    apiRequest<{ connectionId: string; channel: string; status: string }>(
      `/api/channels/${encodeURIComponent(channel)}/oauth/complete`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  testChannelConnection: (channel: string, body: { environment?: string } = {}) =>
    apiRequest<ChannelTestResult>(`/api/channels/${encodeURIComponent(channel)}/test`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  saveExternalConnector: (
    channel: string,
    body: { endpointUrl: string; signingSecret: string; timeoutMs?: number },
  ) =>
    apiRequest<{ channel: string; endpointUrl: string }>(
      `/api/channels/${encodeURIComponent(channel)}/connector`,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  deleteExternalConnector: (channel: string) =>
    apiRequest<{ channel: string; deleted: boolean }>(
      `/api/channels/${encodeURIComponent(channel)}/connector`,
      { method: 'DELETE' },
    ),
  testExternalConnector: (channel: string) =>
    apiRequest<{ ok: boolean; httpStatus: number | null; latencyMs: number; error: string | null }>(
      `/api/channels/${encodeURIComponent(channel)}/connector/test`,
      { method: 'POST' },
    ),
};
