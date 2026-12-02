import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, KeyRound, PlugZap, Settings2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { api, type ChannelSummary, type ChannelTestResult } from '../api/apiClient';

interface Props {
  channel: ChannelSummary;
  onNotice: (msg: string) => void;
}

const ENV_OPTIONS: Record<string, string[]> = {
  reverb: ['production', 'sandbox'],
  discogs: ['production'],
  ebay: ['production', 'sandbox'],
  etsy: ['production', 'draft_only'],
};

export function Tier1ChannelControls({ channel, onNotice }: Props) {
  const qc = useQueryClient();
  const envChoices = ENV_OPTIONS[channel.id] ?? ['production'];
  const [environment, setEnvironment] = useState(channel.connection?.environment ?? envChoices[0] ?? 'production');
  const [patToken, setPatToken] = useState('');
  const [userAgent, setUserAgent] = useState('');
  const [showAppForm, setShowAppForm] = useState(
    channel.authMethod === 'oauth2_pkce' && !channel.hasAppCredentials,
  );
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [ruName, setRuName] = useState('');
  const [shopId, setShopId] = useState('');
  const [awaitingCallback, setAwaitingCallback] = useState(false);
  const [pastedCallbackUrl, setPastedCallbackUrl] = useState('');
  const [testResult, setTestResult] = useState<ChannelTestResult | null>(null);

  const patMut = useMutation({
    mutationFn: () =>
      api.connectChannelPat(channel.id, {
        token: patToken,
        environment,
        ...(userAgent.trim() ? { userAgent: userAgent.trim() } : {}),
      }),
    onSuccess: () => {
      setPatToken('');
      onNotice(`${channel.displayName} Personal Access Token encrypted and saved.`);
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} token error: ${err.message}`),
  });

  const appCredMut = useMutation({
    mutationFn: () =>
      api.saveChannelAppCredentials(channel.id, {
        environment,
        clientId,
        ...(clientSecret.trim() ? { clientSecret: clientSecret.trim() } : {}),
        ...(ruName.trim() ? { ruName: ruName.trim() } : {}),
        ...(shopId.trim() ? { shopId: shopId.trim() } : {}),
      }),
    onSuccess: () => {
      setClientSecret('');
      setShowAppForm(false);
      onNotice(`${channel.displayName} BYO app credentials encrypted and saved.`);
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} app config error: ${err.message}`),
  });

  const oauthStartMut = useMutation({
    mutationFn: () => api.startChannelOAuth(channel.id, { environment }),
    onSuccess: (res) => {
      setAwaitingCallback(true);
      onNotice(`${channel.displayName} OAuth started — finish sign-in or paste the redirected URL below.`);
      window.open(res.authorizeUrl, '_blank', 'noopener,noreferrer');
    },
    onError: (err: Error) => onNotice(`${channel.displayName} OAuth error: ${err.message}`),
  });

  const oauthCompleteMut = useMutation({
    mutationFn: () =>
      api.completeChannelOAuth(channel.id, { callbackUrl: pastedCallbackUrl.trim() }),
    onSuccess: () => {
      setPastedCallbackUrl('');
      setAwaitingCallback(false);
      onNotice(`${channel.displayName} OAuth tokens encrypted and stored.`);
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} callback error: ${err.message}`),
  });

  const testMut = useMutation({
    mutationFn: () => api.testChannelConnection(channel.id, { environment }),
    onSuccess: (res) => {
      setTestResult(res);
      onNotice(
        res.ok
          ? `${channel.displayName} verified (${res.accountLabel ?? 'OK'}, ${res.latencyMs}ms).`
          : `${channel.displayName} test failed: ${res.error ?? 'Unknown error'}`,
      );
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} test error: ${err.message}`),
  });

  return (
    <div className="space-y-2.5 pt-1">
      {envChoices.length > 1 && (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>Environment:</span>
          <select
            aria-label={`${channel.displayName} environment`}
            value={environment}
            onChange={(e) => setEnvironment(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs"
          >
            {envChoices.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>
        </div>
      )}

      {channel.authMethod === 'pat' ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              value={patToken}
              onChange={(e) => setPatToken(e.target.value)}
              placeholder={`Paste ${channel.displayName} Personal Access Token`}
              className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              onClick={() => patMut.mutate()}
              disabled={!patToken.trim() || patMut.isPending}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {patMut.isPending ? 'Saving...' : 'Save Token'}
            </button>
          </div>
          {channel.id === 'discogs' && (
            <input
              type="text"
              value={userAgent}
              onChange={(e) => setUserAgent(e.target.value)}
              placeholder="Optional User-Agent (e.g. MyShop/1.0 +https://...)"
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
            />
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAppForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <Settings2 className="w-3.5 h-3.5" />
              {channel.hasAppCredentials ? 'Update App Credentials' : 'Configure App'}
            </button>
            <button
              type="button"
              onClick={() => oauthStartMut.mutate()}
              disabled={oauthStartMut.isPending}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {channel.hasCredentials ? 'Reconnect OAuth' : 'Connect OAuth'}
            </button>
          </div>

          {showAppForm && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder={channel.id === 'etsy' ? 'Etsy API Keystring (Client ID)' : 'Client ID (App ID)'}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
              />
              {channel.id === 'ebay' && (
                <>
                  <input
                    type="password"
                    value={clientSecret}
                    onChange={(e) => setClientSecret(e.target.value)}
                    placeholder="Client Secret (Cert ID)"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={ruName}
                    onChange={(e) => setRuName(e.target.value)}
                    placeholder="eBay RuName (Redirect URI Name)"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                  />
                </>
              )}
              {channel.id === 'etsy' && (
                <input
                  type="text"
                  value={shopId}
                  onChange={(e) => setShopId(e.target.value)}
                  placeholder="Etsy Shop ID (optional)"
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              )}
              <button
                type="button"
                onClick={() => appCredMut.mutate()}
                disabled={!clientId.trim() || appCredMut.isPending}
                className="px-3 py-1 rounded bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                {appCredMut.isPending ? 'Encrypting...' : 'Save App Credentials'}
              </button>
            </div>
          )}

          {awaitingCallback && (
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={pastedCallbackUrl}
                onChange={(e) => setPastedCallbackUrl(e.target.value)}
                placeholder="Paste redirected callback URL (?code=...&state=...)"
                className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => oauthCompleteMut.mutate()}
                disabled={!pastedCallbackUrl.trim() || oauthCompleteMut.isPending}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-600 disabled:opacity-50"
              >
                {oauthCompleteMut.isPending ? 'Exchanging...' : 'Complete OAuth'}
              </button>
            </div>
          )}
        </div>
      )}

      {channel.hasCredentials && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => testMut.mutate()}
            disabled={testMut.isPending}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            <PlugZap className="w-3.5 h-3.5" />
            {testMut.isPending ? 'Testing...' : 'Test Connection'}
          </button>
          {testResult && (
            <span
              className={`inline-flex items-center gap-1 text-xs ${
                testResult.ok ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <XCircle className="w-3.5 h-3.5" />
              )}
              {testResult.ok
                ? `${testResult.accountLabel ?? 'Connected'} (${testResult.latencyMs}ms)`
                : (testResult.error ?? 'Failed')}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
