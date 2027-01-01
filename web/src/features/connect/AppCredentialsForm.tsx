import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import type { ChannelSummary } from '@/shared/api/apiClient';
import type { AppCredentialFields, useAppCredentials } from './useAppCredentials';

type AppCredentials = ReturnType<typeof useAppCredentials>;

export function AppCredentialsForm({ channel, creds }: { channel: ChannelSummary; creds: AppCredentials }) {
  return (
    <div className="rounded-lg border border-border bg-background p-2.5 space-y-1.5">
      <CredentialInput
        creds={creds}
        name="clientId"
        type="text"
        placeholder={channel.id === 'etsy' ? 'Etsy API Keystring (Client ID)' : 'Client ID (App ID)'}
      />
      {channel.id === 'ebay' && (
        <>
          <CredentialInput creds={creds} name="clientSecret" type="password" placeholder="Client Secret (Cert ID)" />
          <CredentialInput creds={creds} name="ruName" type="text" placeholder="eBay RuName (Redirect URI Name)" />
        </>
      )}
      {channel.id === 'etsy' && (
        <CredentialInput creds={creds} name="shopId" type="text" placeholder="Etsy Shop ID (optional)" />
      )}
      <Button
        size="xs"
        onClick={() => creds.save.mutate()}
        disabled={!creds.fields.clientId.trim() || creds.save.isPending}
      >
        {creds.save.isPending ? 'Encrypting...' : 'Save App Credentials'}
      </Button>
    </div>
  );
}

function CredentialInput(props: {
  creds: AppCredentials;
  name: keyof AppCredentialFields;
  type: 'text' | 'password';
  placeholder: string;
}) {
  const { creds, name, type, placeholder } = props;
  return (
    <Input
      size="xs"
      type={type}
      value={creds.fields[name]}
      onChange={(e) => creds.setField(name, e.target.value)}
      placeholder={placeholder}
    />
  );
}
