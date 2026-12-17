import type { ChannelSummary } from '../../api/apiClient';
import { Tier1ChannelControls } from '../../components/Tier1ChannelControls';
import { Tier2ChannelControls } from '../../components/Tier2ChannelControls';

type Connection = ChannelSummary['connection'];

function isDegraded(conn: Connection): boolean {
  return conn?.status === 'action_required' || conn?.circuit_state === 'open';
}

function statusClass(degraded: boolean, conn: Connection): string {
  if (degraded) return 'bg-rose-200 text-rose-900';
  return conn ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600';
}

function statusLabel(degraded: boolean, conn: Connection): string {
  if (degraded) return 'Action Required';
  return conn ? conn.status : 'Not Connected';
}

export function ChannelCard({ channel, onNotice }: { channel: ChannelSummary; onNotice: (msg: string) => void }) {
  const conn = channel.connection;
  const degraded = isDegraded(conn);
  return (
    <div
      className={`rounded-xl border p-4 space-y-2.5 ${
        degraded ? 'bg-rose-50 border-rose-200' : 'bg-white border-slate-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-sm">{channel.displayName}</div>
          <div className="text-xs text-slate-500">
            Tier {channel.tier} · Mode: {conn?.execution_mode ?? channel.defaultMode} ·{' '}
            {channel.bindingMode}
            {conn?.external_account_id ? ` · ${conn.external_account_id}` : ''}
          </div>
        </div>
        <ChannelBadges channel={channel} degraded={degraded} />
      </div>
      {conn?.last_error && <p className="text-xs text-rose-700 break-words">{conn.last_error}</p>}
      {channel.tier === 1 ? (
        <Tier1ChannelControls channel={channel} onNotice={onNotice} />
      ) : (
        <Tier2ChannelControls channel={channel} onNotice={onNotice} />
      )}
    </div>
  );
}

function ChannelBadges({ channel, degraded }: { channel: ChannelSummary; degraded: boolean }) {
  const conn = channel.connection;
  return (
    <div className="flex items-center gap-1.5">
      {channel.authMethod === 'oauth2_pkce' && channel.hasAppCredentials && (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-100 text-sky-800">
          App Ready
        </span>
      )}
      {channel.externalConnector && (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-100 text-indigo-800">
          Bridge Active
        </span>
      )}
      <span
        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusClass(degraded, conn)}`}
      >
        {statusLabel(degraded, conn)}
      </span>
    </div>
  );
}
