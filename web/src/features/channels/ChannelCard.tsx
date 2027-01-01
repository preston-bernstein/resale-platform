import { Badge } from '@/shared/ui/badge';
import { Card } from '@/shared/ui/card';
import type { ReactNode } from 'react';
import type { ChannelSummary } from '@/shared/api/apiClient';
import { isDegraded, statusLabel, statusTone } from './channelStatus';

export function ChannelCard({ channel, controls }: { channel: ChannelSummary; controls: ReactNode }) {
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
      {controls}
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
