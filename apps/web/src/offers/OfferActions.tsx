import { Check, X } from 'lucide-react';
import { parseUsdToCents } from '../api/apiClient';
import type { OfferCardProps } from './offerCardProps';
import type { RespondParams } from './useOffersPage';

export function OfferActions(props: OfferCardProps) {
  const { thread } = props.offer;
  const respond = (decision: RespondParams['decision'], counterCents?: number) =>
    props.onRespond({ threadId: thread.id, expectedVersion: thread.version, decision, counterCents });
  const counter = () => {
    const cents = parseUsdToCents(props.counterValue);
    if (cents === undefined) return;
    respond('counter', cents);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <button
        type="button"
        onClick={() => respond('accept')}
        disabled={props.responding}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
      >
        <Check className="w-4 h-4" /> Accept & Hold
      </button>
      <CounterOffer {...props} onCounter={counter} />
      <button
        type="button"
        onClick={() => respond('decline')}
        disabled={props.responding}
        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50"
      >
        <X className="w-3.5 h-3.5" /> Decline
      </button>
    </div>
  );
}

function CounterOffer(props: OfferCardProps & { onCounter: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <input
        aria-label="Counter price USD"
        inputMode="decimal"
        value={props.counterValue}
        onChange={(e) => props.onCounterChange(e.target.value)}
        placeholder="Counter $"
        className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
      />
      <button
        type="button"
        onClick={props.onCounter}
        disabled={props.responding}
        className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
      >
        Counter
      </button>
    </div>
  );
}
