import type { ChannelSummary } from '../../api/apiClient';
import type { AppCredentialFields, useAppCredentials } from './useAppCredentials';

const INPUT_CLASS = 'w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs';

type AppCredentials = ReturnType<typeof useAppCredentials>;

function CredentialInput(props: {
  creds: AppCredentials;
  name: keyof AppCredentialFields;
  type: 'text' | 'password';
  placeholder: string;
}) {
  const { creds, name, type, placeholder } = props;
  return (
    <input
      type={type}
      value={creds.fields[name]}
      onChange={(e) => creds.setField(name, e.target.value)}
      placeholder={placeholder}
      className={INPUT_CLASS}
    />
  );
}

export function AppCredentialsForm({ channel, creds }: { channel: ChannelSummary; creds: AppCredentials }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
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
      <button
        type="button"
        onClick={() => creds.save.mutate()}
        disabled={!creds.fields.clientId.trim() || creds.save.isPending}
        className="px-3 py-1 rounded bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
      >
        {creds.save.isPending ? 'Encrypting...' : 'Save App Credentials'}
      </button>
    </div>
  );
}
