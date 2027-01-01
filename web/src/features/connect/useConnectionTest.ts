import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/apiClient';
import type { Tier1Context } from './tier1Context';
import { getChannelsQueryOptions } from '@/shared/api/channelApi';

export function useConnectionTest({ channel, environment, onNotice }: Tier1Context) {
  const qc = useQueryClient();
  const run = useMutation({
    mutationFn: () => api.testChannelConnection(channel.id, { environment }),
    onSuccess: (res) => {
      onNotice(
        res.ok
          ? `${channel.displayName} verified (${res.accountLabel ?? 'OK'}, ${res.latencyMs}ms).`
          : `${channel.displayName} test failed: ${res.error ?? 'Unknown error'}`,
      );
      void qc.invalidateQueries({ queryKey: getChannelsQueryOptions().queryKey });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} test error: ${err.message}`),
  });
  return { result: run.data, run };
}
