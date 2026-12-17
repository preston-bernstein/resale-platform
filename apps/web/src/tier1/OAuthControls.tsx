import { ExternalLink, Settings2 } from 'lucide-react';
import { AppCredentialsForm } from './AppCredentialsForm';
import type { Tier1Context } from './tier1Context';
import { useAppCredentials } from './useAppCredentials';
import { useOAuthFlow } from './useOAuthFlow';

export function OAuthControls(ctx: Tier1Context) {
  const { channel } = ctx;
  const creds = useAppCredentials(ctx);
  const oauth = useOAuthFlow(ctx);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={creds.toggle}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
        >
          <Settings2 className="w-3.5 h-3.5" />
          {channel.hasAppCredentials ? 'Update App Credentials' : 'Configure App'}
        </button>
        <button
          type="button"
          onClick={() => oauth.start.mutate()}
          disabled={oauth.start.isPending}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          {channel.hasCredentials ? 'Reconnect OAuth' : 'Connect OAuth'}
        </button>
      </div>
      {creds.show && <AppCredentialsForm channel={channel} creds={creds} />}
      {oauth.awaitingCallback && <CallbackForm oauth={oauth} />}
    </div>
  );
}

function CallbackForm({ oauth }: { oauth: ReturnType<typeof useOAuthFlow> }) {
  return (
    <div className="flex flex-wrap gap-2">
      <input
        type="text"
        value={oauth.pastedUrl}
        onChange={(e) => oauth.setPastedUrl(e.target.value)}
        placeholder="Paste redirected callback URL (?code=...&state=...)"
        className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
      />
      <button
        type="button"
        onClick={() => oauth.complete.mutate()}
        disabled={!oauth.pastedUrl.trim() || oauth.complete.isPending}
        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-600 disabled:opacity-50"
      >
        {oauth.complete.isPending ? 'Exchanging...' : 'Complete OAuth'}
      </button>
    </div>
  );
}
