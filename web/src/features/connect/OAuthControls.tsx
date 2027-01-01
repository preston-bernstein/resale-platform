import { ExternalLink, Settings2 } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import type { Tier1Context } from './tier1Context';
import { useAppCredentials } from './useAppCredentials';
import { useOAuthFlow } from './useOAuthFlow';
import { AppCredentialsForm } from './AppCredentialsForm';

export function OAuthControls(ctx: Tier1Context) {
  const { channel } = ctx;
  const creds = useAppCredentials(ctx);
  const oauth = useOAuthFlow(ctx);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={creds.toggle}>
          <Settings2 className="w-3.5 h-3.5" />
          {channel.hasAppCredentials ? 'Update App Credentials' : 'Configure App'}
        </Button>
        <Button size="sm" onClick={() => oauth.start.mutate()} disabled={oauth.start.isPending}>
          <ExternalLink className="w-3.5 h-3.5" />
          {channel.hasCredentials ? 'Reconnect OAuth' : 'Connect OAuth'}
        </Button>
      </div>
      {creds.show && <AppCredentialsForm channel={channel} creds={creds} />}
      {oauth.awaitingCallback && <CallbackForm oauth={oauth} />}
    </div>
  );
}

function CallbackForm({ oauth }: { oauth: ReturnType<typeof useOAuthFlow> }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Input
        size="sm"
        value={oauth.pastedUrl}
        onChange={(e) => oauth.setPastedUrl(e.target.value)}
        placeholder="Paste redirected callback URL (?code=...&state=...)"
        className="flex-1 min-w-45"
      />
      <Button
        variant="success"
        size="sm"
        onClick={() => oauth.complete.mutate()}
        disabled={!oauth.pastedUrl.trim() || oauth.complete.isPending}
      >
        {oauth.complete.isPending ? 'Exchanging...' : 'Complete OAuth'}
      </Button>
    </div>
  );
}
