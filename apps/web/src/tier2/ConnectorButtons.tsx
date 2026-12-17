import { PlugZap, Trash2 } from 'lucide-react';

interface ConnectorButtonsProps {
  displayName: string;
  pinging: boolean;
  onPing: () => void;
  onRemove: () => void;
}

export function ConnectorButtons({ displayName, pinging, onPing, onRemove }: ConnectorButtonsProps) {
  return (
    <>
      <button
        type="button"
        onClick={onPing}
        disabled={pinging}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
      >
        <PlugZap className="w-3.5 h-3.5" />
        {pinging ? 'Pinging...' : 'Ping Bridge'}
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${displayName} webhook bridge`}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs hover:bg-rose-50"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </>
  );
}
