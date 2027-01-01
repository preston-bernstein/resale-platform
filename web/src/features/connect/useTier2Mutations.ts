import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type ChannelSummary } from '@/shared/api/apiClient';
import { getChannelsQueryOptions } from '@/shared/api/channelApi';

type Notify = (message: string) => void;

export function useConsentToggle(channel: ChannelSummary, onNotice: Notify) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => api.setChannelConsent(channel.id, enabled),
    onSuccess: (_res, enabled) => {
      onNotice(`${channel.displayName} automation consent ${enabled ? 'enabled' : 'revoked'}.`);
      void qc.invalidateQueries({ queryKey: getChannelsQueryOptions().queryKey });
    },
    onError: (err: Error) => onNotice(`Error: ${err.message}`),
  });
}

export function useSaveConnector(options: {
  channel: ChannelSummary;
  endpointUrl: string;
  signingSecret: string;
  onSaved: () => void;
  onNotice: Notify;
}) {
  const qc = useQueryClient();
  const { channel, onNotice } = options;
  return useMutation({
    mutationFn: () =>
      api.saveExternalConnector(channel.id, {
        endpointUrl: options.endpointUrl.trim(),
        signingSecret: options.signingSecret.trim(),
      }),
    onSuccess: () => {
      options.onSaved();
      onNotice(`${channel.displayName} signed webhook connector saved.`);
      void qc.invalidateQueries({ queryKey: getChannelsQueryOptions().queryKey });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} connector error: ${err.message}`),
  });
}

export function useTestConnector(channel: ChannelSummary, onNotice: Notify) {
  return useMutation({
    mutationFn: () => api.testExternalConnector(channel.id),
    onSuccess: (res) =>
      onNotice(
        res.ok
          ? `${channel.displayName} webhook connector responded HTTP ${res.httpStatus} (${res.latencyMs}ms).`
          : `${channel.displayName} webhook connector failed: ${res.error ?? 'Unknown error'}`,
      ),
    onError: (err: Error) => onNotice(`${channel.displayName} ping error: ${err.message}`),
  });
}

export function useDeleteConnector(options: {
  channel: ChannelSummary;
  onDeleted: () => void;
  onNotice: Notify;
}) {
  const qc = useQueryClient();
  const { channel, onNotice } = options;
  return useMutation({
    mutationFn: () => api.deleteExternalConnector(channel.id),
    onSuccess: () => {
      options.onDeleted();
      onNotice(`${channel.displayName} webhook connector removed.`);
      void qc.invalidateQueries({ queryKey: getChannelsQueryOptions().queryKey });
    },
    onError: (err: Error) => onNotice(`Remove error: ${err.message}`),
  });
}
