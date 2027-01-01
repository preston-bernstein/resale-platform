import { PlugZap, Trash2 } from 'lucide-react';
import { Button } from '@/shared/ui/button';

interface ConnectorButtonsProps {
  displayName: string;
  pinging: boolean;
  onPing: () => void;
  onRemove: () => void;
}

export function ConnectorButtons({ displayName, pinging, onPing, onRemove }: ConnectorButtonsProps) {
  return (
    <>
      <Button variant="outline" size="sm" onClick={onPing} disabled={pinging}>
        <PlugZap className="w-3.5 h-3.5" />
        {pinging ? 'Pinging...' : 'Ping Bridge'}
      </Button>
      <Button
        variant="destructive-outline"
        size="icon"
        onClick={onRemove}
        aria-label={`Remove ${displayName} webhook bridge`}
      >
        <Trash2 className="w-3.5 h-3.5" />
      </Button>
    </>
  );
}
