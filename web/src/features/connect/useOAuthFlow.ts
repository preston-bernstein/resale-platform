import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/shared/api/apiClient';
import type { Tier1Context } from './tier1Context';
import { getChannelsQueryOptions } from '@/shared/api/channelApi';

export function useOAuthFlow({ channel, environment, onNotice }: Tier1Context) {
  const qc = useQueryClient();
  const [awaitingCallback, setAwaitingCallback] = useState(false);
  const [pastedUrl, setPastedUrl] = useState('');
  const start = useMutation({
    mutationFn: () => api.startChannelOAuth(channel.id, { environment }),
    onSuccess: (res) => {
      setAwaitingCallback(true);
      onNotice(`${channel.displayName} OAuth started — finish sign-in or paste the redirected URL below.`);
      window.open(res.authorizeUrl, '_blank', 'noopener,noreferrer');
    },
    onError: (err: Error) => onNotice(`${channel.displayName} OAuth error: ${err.message}`),
  });
  const complete = useMutation({
    mutationFn: () => api.completeChannelOAuth(channel.id, { callbackUrl: pastedUrl.trim() }),
    onSuccess: () => {
      setPastedUrl('');
      setAwaitingCallback(false);
      onNotice(`${channel.displayName} OAuth tokens encrypted and stored.`);
      void qc.invalidateQueries({ queryKey: getChannelsQueryOptions().queryKey });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} callback error: ${err.message}`),
  });
  return { awaitingCallback, pastedUrl, setPastedUrl, start, complete };
}
