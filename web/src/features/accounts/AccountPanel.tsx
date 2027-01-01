import { History, LogIn } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/shared/ui/button';
import type { ChannelSummary } from '@/shared/api/apiClient';
import { ActivityList } from './ActivityList';
import { ConnectDialog } from './ConnectDialog';

export function AccountPanel({ channel }: { channel: ChannelSummary }) {
  const [connecting, setConnecting] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {channel.automation && (
          <Button size="sm" onClick={() => setConnecting(true)}>
            <LogIn />
            Connect account
          </Button>
        )}
        <Button size="sm" variant="ghost" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
          <History />
          History
        </Button>
      </div>
      {showHistory && <ActivityList channel={channel.id} />}
      {connecting && <ConnectDialog channel={channel} onClose={() => setConnecting(false)} />}
    </div>
  );
}
