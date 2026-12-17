import { BellRing, Mail } from 'lucide-react';

interface ChannelsHeaderProps {
  onToggleEmailIngest: () => void;
  onTestPush: () => void;
  pushPending: boolean;
}

export function ChannelsHeader({ onToggleEmailIngest, onTestPush, pushPending }: ChannelsHeaderProps) {
  return (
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
          onClick={onToggleEmailIngest}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50"
        >
          <Mail className="w-3.5 h-3.5" />
          Ingest Sale Email
        </button>
        <button
          type="button"
          onClick={onTestPush}
          disabled={pushPending}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
        >
          <BellRing className="w-3.5 h-3.5 text-emerald-400" />
          {pushPending ? 'Testing...' : 'Send Test ntfy Push'}
        </button>
      </div>
    </div>
  );
}
