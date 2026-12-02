import { useMutation, useQuery } from '@tanstack/react-query';
import { BellRing, Download, Mail } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/apiClient';
import { Tier1ChannelControls } from '../components/Tier1ChannelControls';
import { Tier2ChannelControls } from '../components/Tier2ChannelControls';

export function ChannelsPage() {
  const { channel: focusChannel } = useParams();
  const [searchParams] = useSearchParams();
  const initialNotice =
    searchParams.get('connected') === '1' && focusChannel
      ? `${focusChannel} OAuth connection completed.`
      : null;
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [showEmailIngest, setShowEmailIngest] = useState(false);
  const [emailFrom, setEmailFrom] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailText, setEmailText] = useState('');

  const { data, isLoading } = useQuery({ queryKey: ['channels'], queryFn: api.listChannels });

  const testPush = useMutation({
    mutationFn: api.sendTestNotification,
    onSuccess: (res) => setNotice(`Test ntfy push sent to topic "${res.topic}".`),
    onError: (err: Error) => setNotice(`ntfy error: ${err.message}`),
  });

  const emailMut = useMutation({
    mutationFn: () =>
      api.ingestSaleEmail({
        messageId: `manual-${Date.now()}`,
        from: emailFrom.trim(),
        subject: emailSubject.trim(),
        text: emailText,
      }),
    onSuccess: (res) => {
      setEmailFrom('');
      setEmailSubject('');
      setEmailText('');
      setShowEmailIngest(false);
      setNotice(`Sale email ingest result: ${res.status}`);
    },
    onError: (err: Error) => setNotice(`Email ingest error: ${err.message}`),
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
            Connect Tier-1 APIs (PAT or BYO OAuth2 PKCE), export official CSV packs, sync sale emails, or attach signed webhook bridges.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEmailIngest((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50"
          >
            <Mail className="w-3.5 h-3.5" />
            Ingest Sale Email
          </button>
          <button
            type="button"
            onClick={() => testPush.mutate()}
            disabled={testPush.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            <BellRing className="w-3.5 h-3.5 text-emerald-400" />
            {testPush.isPending ? 'Testing...' : 'Send Test ntfy Push'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-600">
          <span className="font-semibold text-slate-800">Official CSV Bulk Exports:</span> Export your inventory for bulk upload without sharing passwords.
        </div>
        <div className="flex flex-wrap gap-2">
          {(['generic', 'poshmark', 'fb_commerce'] as const).map((fmt) => (
            <a
              key={fmt}
              href={api.getCsvExportUrl(fmt)}
              download={`resale-${fmt}.csv`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 text-xs font-medium hover:bg-slate-100"
            >
              <Download className="w-3.5 h-3.5" />
              {fmt === 'generic'
                ? 'Generic CSV'
                : fmt === 'poshmark'
                  ? 'Poshmark Bulk CSV'
                  : 'FB Commerce CSV'}
            </a>
          ))}
        </div>
      </div>

      {showEmailIngest && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="text-sm font-semibold">Email-to-Event Sale Sync</div>
          <p className="text-xs text-slate-600">
            Paste a sale confirmation email to match an active listing and trigger delist fan-out, or forward emails from n8n/IMAP to{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100">POST /api/listings/email-sale-ingest</code>.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input
              type="text"
              value={emailFrom}
              onChange={(e) => setEmailFrom(e.target.value)}
              placeholder="From (e.g. orders@poshmark.com)"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="Subject (e.g. Congrats! Your item sold)"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <textarea
            rows={3}
            value={emailText}
            onChange={(e) => setEmailText(e.target.value)}
            placeholder="Paste sale email body (order #, title, sale price)..."
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={() => emailMut.mutate()}
            disabled={!emailFrom.trim() || !emailSubject.trim() || emailMut.isPending}
            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            {emailMut.isPending ? 'Processing...' : 'Process Sale Email'}
          </button>
        </div>
      )}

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
                      {conn?.external_account_id ? ` · ${conn.external_account_id}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ch.authMethod === 'oauth2_pkce' && ch.hasAppCredentials && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-100 text-sky-800">
                        App Ready
                      </span>
                    )}
                    {ch.externalConnector && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-100 text-indigo-800">
                        Bridge Active
                      </span>
                    )}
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
                </div>

                {conn?.last_error && (
                  <p className="text-xs text-rose-700 break-words">{conn.last_error}</p>
                )}

                {ch.tier === 1 ? (
                  <Tier1ChannelControls channel={ch} onNotice={setNotice} />
                ) : (
                  <Tier2ChannelControls channel={ch} onNotice={setNotice} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
