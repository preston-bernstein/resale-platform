import { AlertCircle, Copy } from 'lucide-react';
import { Alert } from '@/shared/ui/alert';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import type { OfferWithCard } from '@/shared/api/apiClient';
import { formatCents } from '@/shared/lib/format';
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
    <Card asChild arrange="stack" effect="raised">
      <article>
      <OfferHeading thread={thread} card={card} />
      {card && <DecisionGrid card={card} />}
      {card?.nonBindingWarning && <NonBindingWarning />}
      {card?.cannedLocalReply && (
        <CannedReply text={card.cannedLocalReply} copied={props.copied} onCopy={props.onCopyReply} />
      )}
      <OfferActions {...props} />
    </article>
    </Card>
  );
}

function DecisionGrid({ card }: { card: Card }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-background rounded-lg p-3 text-xs">
      <div>
        <div className="text-muted-foreground">Buyer Offer</div>
        <div className="font-bold text-sm">{formatCents(card.offerGrossCents)}</div>
      </div>
      <div>
        <div className="text-muted-foreground">Est. Fees</div>
        <div className="font-semibold text-sm text-foreground-soft">-{formatCents(card.channelFeeCents)}</div>
      </div>
      <div>
        <div className="text-muted-foreground">Net Payout</div>
        <div className="font-bold text-sm text-success-foreground">{formatCents(card.estimatedNetCents)}</div>
      </div>
      <div>
        <div className="text-muted-foreground">Est. Profit</div>
        <div
          className={`font-bold text-sm ${
            card.estimatedProfitCents >= 0 ? 'text-success-foreground' : 'text-destructive-emphasis'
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
    <Alert variant="warning">
      <AlertCircle className="w-4 h-4 shrink-0" />
      Non-binding channel — hold item until payment or cash pickup is confirmed.
    </Alert>
  );
}

function CannedReply(props: { text: string; copied: boolean; onCopy: (text: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2 bg-background border border-border rounded-lg px-3 py-2 text-xs">
      <span className="text-foreground-soft italic">"{props.text}"</span>
      <Button variant="outline" size="xs" onClick={() => props.onCopy(props.text)} className="shrink-0">
        <Copy className="w-3.5 h-3.5" />
        {props.copied ? 'Copied' : 'Copy'}
      </Button>
    </div>
  );
}

function OfferHeading({ thread, card }: { thread: OfferWithCard['thread']; card: Card | null }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 className="font-semibold text-base">{thread.item_title}</h2>
        <div className="text-xs text-muted-foreground">
          {thread.channel} · Buyer: {thread.buyer_handle} · Version {thread.version}
        </div>
      </div>
      {card && (
        <Badge variant="success">Rec: {card.recommendedAction}</Badge>
      )}
    </div>
  );
}
