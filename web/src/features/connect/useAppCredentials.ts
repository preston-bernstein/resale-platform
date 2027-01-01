import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/shared/api/apiClient';
import type { Tier1Context } from './tier1Context';
import { getChannelsQueryOptions } from '@/shared/api/channelApi';

export interface AppCredentialFields {
  clientId: string;
  clientSecret: string;
  ruName: string;
  shopId: string;
}

const EMPTY_CREDENTIALS: AppCredentialFields = { clientId: '', clientSecret: '', ruName: '', shopId: '' };

export function useAppCredentials({ channel, environment, onNotice }: Tier1Context) {
  const qc = useQueryClient();
  // WHY: undefined until the operator toggles it; until then the server's answer decides.
  const [open, setOpen] = useState<boolean>();
  const show = open ?? (channel.authMethod === 'oauth2_pkce' && !channel.hasAppCredentials);
  const [fields, setFields] = useState(EMPTY_CREDENTIALS);
  const setField = (key: keyof AppCredentialFields, value: string) =>
    setFields((prev) => ({ ...prev, [key]: value }));
  const save = useMutation({
    mutationFn: () =>
      api.saveChannelAppCredentials(channel.id, {
        environment,
        clientId: fields.clientId,
        ...(fields.clientSecret.trim() ? { clientSecret: fields.clientSecret.trim() } : {}),
        ...(fields.ruName.trim() ? { ruName: fields.ruName.trim() } : {}),
        ...(fields.shopId.trim() ? { shopId: fields.shopId.trim() } : {}),
      }),
    onSuccess: () => {
      setField('clientSecret', '');
      setOpen(false);
      onNotice(`${channel.displayName} BYO app credentials encrypted and saved.`);
      void qc.invalidateQueries({ queryKey: getChannelsQueryOptions().queryKey });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} app config error: ${err.message}`),
  });
  return { show, toggle: () => setOpen(!show), fields, setField, save };
}
