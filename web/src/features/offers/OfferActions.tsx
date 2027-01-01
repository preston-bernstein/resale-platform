import { Check, X } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { parseUsdToCents } from '@/shared/lib/format';
import type { RespondParams } from './useOffersPage';
import type { OfferCardProps } from './offerCardProps';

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
      <Button variant="success" onClick={() => respond('accept')} disabled={props.responding}>
        <Check className="w-4 h-4" /> Accept & Hold
      </Button>
      <CounterOffer {...props} onCounter={counter} />
      <Button variant="destructive-outline" size="sm" onClick={() => respond('decline')} disabled={props.responding}>
        <X className="w-3.5 h-3.5" /> Decline
      </Button>
    </div>
  );
}

function CounterOffer(props: OfferCardProps & { onCounter: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <Input
        aria-label="Counter price USD"
        inputMode="decimal"
        size="sm"
        value={props.counterValue}
        onChange={(e) => props.onCounterChange(e.target.value)}
        placeholder="Counter $"
        className="w-24"
      />
      <Button onClick={props.onCounter} disabled={props.responding}>
        Counter
      </Button>
    </div>
  );
}
