import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/shared/api/apiClient';
import type { Tier1Context } from './tier1Context';
import { getChannelsQueryOptions } from '@/shared/api/channelApi';

export function usePatConnection({ channel, environment, onNotice }: Tier1Context) {
  const qc = useQueryClient();
  const [token, setToken] = useState('');
  const [userAgent, setUserAgent] = useState('');
  const save = useMutation({
    mutationFn: () =>
      api.connectChannelPat(channel.id, {
        token,
        environment,
        ...(userAgent.trim() ? { userAgent: userAgent.trim() } : {}),
      }),
    onSuccess: () => {
      setToken('');
      onNotice(`${channel.displayName} Personal Access Token encrypted and saved.`);
      void qc.invalidateQueries({ queryKey: getChannelsQueryOptions().queryKey });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} token error: ${err.message}`),
  });
  return { token, setToken, userAgent, setUserAgent, save };
}
