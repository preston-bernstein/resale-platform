import { AlertCircle, Copy } from 'lucide-react';
import { formatCents, type OfferWithCard } from '../api/apiClient';
import { OfferActions } from './OfferActions';
import type { OfferCardProps } from './offerCardProps';

export type { OfferCardProps };

type Card = NonNullable<OfferWithCard['decisionCard']>;

export function suggestedCounterText(card: Card | null): string {
  return card?.suggestedCounterCents ? (card.suggestedCounterCents / 100).toFixed(2) : '';
}

export function OfferCard(props: OfferCardProps) {
  const { thread, decisionCard: card } = props.offer;
  return (
    <article className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
      <OfferHeading thread={thread} card={card} />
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

function OfferHeading({ thread, card }: { thread: OfferWithCard['thread']; card: Card | null }) {
  return (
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
  );
}
