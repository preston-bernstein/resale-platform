import { AlertCircle, Check, Copy, X } from 'lucide-react';
import { formatCents, type OfferWithCard, parseUsdToCents } from '../../api/apiClient';
import type { RespondParams } from './useOffersPage';

type Card = NonNullable<OfferWithCard['decisionCard']>;

export interface OfferCardProps {
  offer: OfferWithCard;
  counterValue: string;
  onCounterChange: (value: string) => void;
  copied: boolean;
  onCopyReply: (text: string) => void;
  onRespond: (params: RespondParams) => void;
  responding: boolean;
}

export function suggestedCounterText(card: Card | null): string {
  return card?.suggestedCounterCents ? (card.suggestedCounterCents / 100).toFixed(2) : '';
}

export function OfferCard(props: OfferCardProps) {
  const { thread, decisionCard: card } = props.offer;
  return (
    <article className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-base">{thread.item_title}</h2>
          <div className="text-xs text-slate-500">
            {thread.channel} · Buyer: {thread.buyer_handle} · Version {thread.version}
          </div>
        </div>
        {card && (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            Rec: {card.recommendedAction}
          </span>
        )}
      </div>
      {card && <DecisionGrid card={card} />}
      {card?.nonBindingWarning && <NonBindingWarning />}
      {card?.cannedLocalReply && (
        <CannedReply text={card.cannedLocalReply} copied={props.copied} onCopy={props.onCopyReply} />
      )}
      <OfferActions {...props} />
    </article>
  );
}

function DecisionGrid({ card }: { card: Card }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 rounded-lg p-3 text-xs">
      <div>
        <div className="text-slate-500">Buyer Offer</div>
        <div className="font-bold text-sm">{formatCents(card.offerGrossCents)}</div>
      </div>
      <div>
        <div className="text-slate-500">Est. Fees</div>
        <div className="font-semibold text-sm text-slate-700">-{formatCents(card.channelFeeCents)}</div>
      </div>
      <div>
        <div className="text-slate-500">Net Payout</div>
        <div className="font-bold text-sm text-emerald-700">{formatCents(card.estimatedNetCents)}</div>
      </div>
      <div>
        <div className="text-slate-500">Est. Profit</div>
        <div
          className={`font-bold text-sm ${
            card.estimatedProfitCents >= 0 ? 'text-emerald-700' : 'text-rose-600'
          }`}
        >
          {formatCents(card.estimatedProfitCents)}
        </div>
      </div>
    </div>
  );
}

function NonBindingWarning() {
  return (
    <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
      <AlertCircle className="w-4 h-4 shrink-0" />
      Non-binding channel — hold item until payment or cash pickup is confirmed.
    </div>
  );
}

function CannedReply(props: { text: string; copied: boolean; onCopy: (text: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
      <span className="text-slate-700 italic">"{props.text}"</span>
      <button
        type="button"
        onClick={() => props.onCopy(props.text)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 font-medium shrink-0"
      >
        <Copy className="w-3.5 h-3.5" />
        {props.copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

function OfferActions(props: OfferCardProps) {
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
          onClick={counter}
          disabled={props.responding}
          className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
        >
          Counter
        </button>
      </div>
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
