import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, ExternalLink, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/apiClient';

export function ChannelsPage() {
  const { channel: focusChannel } = useParams();
  const qc = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ['channels'], queryFn: api.listChannels });

  const consentMut = useMutation({
    mutationFn: (params: { channel: string; enabled: boolean }) =>
      api.setChannelConsent(params.channel, params.enabled),
    onSuccess: (_res, vars) => {
      setNotice(
        `${vars.channel} automation consent ${vars.enabled ? 'enabled' : 'revoked'}.`,
      );
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => setNotice(`Error: ${err.message}`),
  });

  const oauthMut = useMutation({
    mutationFn: (channel: string) => api.startChannelOAuth(channel),
    onSuccess: (res) => {
      setNotice(`OAuth PKCE URL generated — opening ${res.authorizeUrl}`);
      window.open(res.authorizeUrl, '_blank', 'noopener,noreferrer');
    },
    onError: (err: Error) => setNotice(`OAuth error: ${err.message}`),
  });

  const testPush = useMutation({
    mutationFn: api.sendTestNotification,
    onSuccess: (res) => setNotice(`Test ntfy push sent to topic "${res.topic}".`),
    onError: (err: Error) => setNotice(`ntfy error: ${err.message}`),
  });

  const channels = (data?.channels ?? []).filter(
    (c) => !focusChannel || c.id === focusChannel,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Channels & Alerts</h1>
          <p className="text-sm text-slate-600">
            Manage Tier-1 OAuth connections, Tier-2 automation consent, and external ntfy delivery.
          </p>
        </div>
        <button
          type="button"
          onClick={() => testPush.mutate()}
          disabled={testPush.isPending}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
        >
          <BellRing className="w-4 h-4 text-emerald-400" />
          {testPush.isPending ? 'Testing...' : 'Send Test ntfy Push'}
        </button>
      </div>

      {notice && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-900">
          {notice}
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading marketplace catalog...</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {channels.map((ch) => {
            const conn = ch.connection;
            const degraded = conn?.status === 'action_required' || conn?.circuit_state === 'open';
            return (
              <div
                key={ch.id}
                className={`rounded-xl border p-4 space-y-2.5 ${
                  degraded ? 'bg-rose-50 border-rose-200' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm">{ch.displayName}</div>
                    <div className="text-xs text-slate-500">
                      Tier {ch.tier} · Mode: {conn?.execution_mode ?? ch.defaultMode} ·{' '}
                      {ch.bindingMode}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      degraded
                        ? 'bg-rose-200 text-rose-900'
                        : conn
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {degraded ? 'Action Required' : conn ? conn.status : 'Not Connected'}
                  </span>
                </div>

                {conn?.last_error && (
                  <p className="text-xs text-rose-700 break-words">{conn.last_error}</p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  {ch.tier === 1 ? (
                    <button
                      type="button"
                      onClick={() => oauthMut.mutate(ch.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {conn ? 'Reconnect OAuth' : 'Connect OAuth'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        consentMut.mutate({
                          channel: ch.id,
                          enabled: !conn?.has_active_consent,
                        })
                      }
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        conn?.has_active_consent
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {conn?.has_active_consent
                        ? 'Automation Consent Active'
                        : 'Enable Opt-In Automation'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
