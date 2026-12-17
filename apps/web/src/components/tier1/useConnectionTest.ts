import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type ChannelTestResult } from '../../api/apiClient';
import type { Tier1Context } from './tier1Context';

export function useConnectionTest({ channel, environment, onNotice }: Tier1Context) {
  const qc = useQueryClient();
  const [result, setResult] = useState<ChannelTestResult | null>(null);
  const run = useMutation({
    mutationFn: () => api.testChannelConnection(channel.id, { environment }),
    onSuccess: (res) => {
      setResult(res);
      onNotice(
        res.ok
          ? `${channel.displayName} verified (${res.accountLabel ?? 'OK'}, ${res.latencyMs}ms).`
          : `${channel.displayName} test failed: ${res.error ?? 'Unknown error'}`,
      );
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} test error: ${err.message}`),
  });
  return { result, run };
}
