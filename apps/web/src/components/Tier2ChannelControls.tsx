import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PlugZap, ShieldCheck, Trash2, Webhook } from 'lucide-react';
import { useState } from 'react';
import { api, type ChannelSummary } from '../api/apiClient';

interface Props {
  channel: ChannelSummary;
  onNotice: (msg: string) => void;
}

export function Tier2ChannelControls({ channel, onNotice }: Props) {
  const qc = useQueryClient();
  const conn = channel.connection;
  const existingConnector = channel.externalConnector ?? null;
  const [showConnectorForm, setShowConnectorForm] = useState(false);
  const [endpointUrl, setEndpointUrl] = useState(existingConnector?.endpointUrl ?? '');
  const [signingSecret, setSigningSecret] = useState('');

  const consentMut = useMutation({
    mutationFn: (enabled: boolean) => api.setChannelConsent(channel.id, enabled),
    onSuccess: (_res, enabled) => {
      onNotice(`${channel.displayName} automation consent ${enabled ? 'enabled' : 'revoked'}.`);
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => onNotice(`Error: ${err.message}`),
  });

  const saveConnMut = useMutation({
    mutationFn: () =>
      api.saveExternalConnector(channel.id, {
        endpointUrl: endpointUrl.trim(),
        signingSecret: signingSecret.trim(),
      }),
    onSuccess: () => {
      setSigningSecret('');
      setShowConnectorForm(false);
      onNotice(`${channel.displayName} signed webhook connector saved.`);
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => onNotice(`${channel.displayName} connector error: ${err.message}`),
  });

  const testConnMut = useMutation({
    mutationFn: () => api.testExternalConnector(channel.id),
    onSuccess: (res) =>
      onNotice(
        res.ok
          ? `${channel.displayName} webhook connector responded HTTP ${res.httpStatus} (${res.latencyMs}ms).`
          : `${channel.displayName} webhook connector failed: ${res.error ?? 'Unknown error'}`,
      ),
    onError: (err: Error) => onNotice(`${channel.displayName} ping error: ${err.message}`),
  });

  const deleteConnMut = useMutation({
    mutationFn: () => api.deleteExternalConnector(channel.id),
    onSuccess: () => {
      setEndpointUrl('');
      onNotice(`${channel.displayName} webhook connector removed.`);
      void qc.invalidateQueries({ queryKey: ['channels'] });
    },
    onError: (err: Error) => onNotice(`Remove error: ${err.message}`),
  });

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => consentMut.mutate(!conn?.has_active_consent)}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border ${
            conn?.has_active_consent
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-slate-700 border-slate-300'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          {conn?.has_active_consent ? 'Automation Consent Active' : 'Enable Opt-In Automation'}
        </button>

        <button
          type="button"
          onClick={() => setShowConnectorForm((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
        >
          <Webhook className="w-3.5 h-3.5" />
          {existingConnector ? 'Edit Webhook Bridge' : 'Webhook Bridge'}
        </button>

        {existingConnector && (
          <>
            <button
              type="button"
              onClick={() => testConnMut.mutate()}
              disabled={testConnMut.isPending}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
            >
              <PlugZap className="w-3.5 h-3.5" />
              {testConnMut.isPending ? 'Pinging...' : 'Ping Bridge'}
            </button>
            <button
              type="button"
              onClick={() => deleteConnMut.mutate()}
              aria-label={`Remove ${channel.displayName} webhook bridge`}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {existingConnector && !showConnectorForm && (
        <p className="text-[11px] text-slate-500 truncate">
          Signed outbound bridge: {existingConnector.endpointUrl}
        </p>
      )}

      {showConnectorForm && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
          <input
            type="url"
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
            placeholder="Connector Endpoint URL (e.g. http://n8n:5678/webhook/channel)"
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          />
          <input
            type="password"
            value={signingSecret}
            onChange={(e) => setSigningSecret(e.target.value)}
            placeholder="HMAC-SHA256 Signing Secret (min 8 chars)"
            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={() => saveConnMut.mutate()}
            disabled={!endpointUrl.trim() || signingSecret.trim().length < 8 || saveConnMut.isPending}
            className="px-3 py-1 rounded bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            {saveConnMut.isPending ? 'Saving...' : 'Save Bridge'}
          </button>
        </div>
      )}
    </div>
  );
}
