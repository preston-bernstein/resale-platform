import { Badge } from '@/ui/badge';
import { Card } from '@/ui/card';
import type { ChannelSummary } from '../api/apiClient';
import { isDegraded, statusLabel, statusTone } from './channelStatus';
import { Tier1ChannelControls } from '../components/Tier1ChannelControls';
import { Tier2ChannelControls } from '../components/Tier2ChannelControls';

export function ChannelCard({ channel, onNotice }: { channel: ChannelSummary; onNotice: (msg: string) => void }) {
  const conn = channel.connection;
  const degraded = isDegraded(conn);
  return (
    <Card tone={degraded ? 'danger' : 'default'} arrange="stack-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-sm">{channel.displayName}</div>
          <div className="text-xs text-muted-foreground">
            Tier {channel.tier} · Mode: {conn?.execution_mode ?? channel.defaultMode} ·{' '}
            {channel.bindingMode}
            {conn?.external_account_id ? ` · ${conn.external_account_id}` : ''}
          </div>
        </div>
        <ChannelBadges channel={channel} degraded={degraded} />
      </div>
      {conn?.last_error && <p className="text-xs text-destructive break-words">{conn.last_error}</p>}
      {channel.tier === 1 ? (
        <Tier1ChannelControls channel={channel} onNotice={onNotice} />
      ) : (
        <Tier2ChannelControls channel={channel} onNotice={onNotice} />
      )}
    </Card>
  );
}

function ChannelBadges({ channel, degraded }: { channel: ChannelSummary; degraded: boolean }) {
  const conn = channel.connection;
  return (
    <div className="flex items-center gap-1.5">
      {channel.authMethod === 'oauth2_pkce' && channel.hasAppCredentials && (
        <Badge variant="info" size="tag">
          App Ready
        </Badge>
      )}
      {channel.externalConnector && (
        <Badge variant="accent" size="tag">
          Bridge Active
        </Badge>
      )}
      <Badge variant={statusTone(degraded, conn)} size="tag">
        {statusLabel(degraded, conn)}
      </Badge>
    </div>
  );
}
