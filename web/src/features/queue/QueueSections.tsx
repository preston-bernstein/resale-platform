import { Link } from 'react-router-dom';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import type { ManualTask, OfferWithCard } from '@/shared/api/apiClient';
import { formatCents } from '@/shared/lib/format';

const OFFER_PREVIEW_LIMIT = 5;

export function UrgentTasksSection({ tasks }: { tasks: ManualTask[] }) {
  return (
    <Card asChild arrange="stack">
      <section>
      <SectionHeader title="Urgent Tier-2 Delist Tasks" to="/tasks" linkLabel="View all tasks" />
      {tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">All clear — no urgent manual delists pending.</p>
      ) : (
        <ul className="divide-y divide-muted">
          {tasks.map((t) => (
            <li key={t.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-medium text-sm">{t.item_title}</div>
                <div className="text-xs text-destructive-emphasis font-medium">
                  Delist from {t.channel} immediately
                </div>
              </div>
              <Button asChild variant="destructive-outline" size="sm">
                <Link to={`/tasks/${t.id}`}>Open</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
      </section>
    </Card>
  );
}

export function ActiveOffersSection({ offers }: { offers: OfferWithCard[] }) {
  return (
    <Card asChild arrange="stack">
      <section>
      <SectionHeader title="Active Offers" to="/offers" linkLabel="Open inbox" />
      {offers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No active buyer offers waiting for review.</p>
      ) : (
        <ul className="divide-y divide-muted">
          {offers.slice(0, OFFER_PREVIEW_LIMIT).map((offer) => (
            <OfferRow key={offer.thread.id} offer={offer} />
          ))}
        </ul>
      )}
      </section>
    </Card>
  );
}

function OfferRow({ offer }: { offer: OfferWithCard }) {
  const { thread, decisionCard } = offer;
  return (
    <li className="py-2.5 flex items-center justify-between gap-2">
      <div>
        <div className="font-medium text-sm">{thread.item_title}</div>
        <div className="text-xs text-muted-foreground">
          {thread.channel} · {thread.buyer_handle} · Offer{' '}
          <span className="font-semibold text-foreground">
            {formatCents(thread.latest_buyer_offer_cents)}
          </span>
          {decisionCard && <span> · Est. Net {formatCents(decisionCard.estimatedNetCents)}</span>}
        </div>
      </div>
      <Button asChild size="sm">
        <Link to={`/offers/${thread.id}`}>Review</Link>
      </Button>
    </li>
  );
}

function SectionHeader(props: { title: string; to: string; linkLabel: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="font-semibold text-sm text-foreground">{props.title}</h2>
      <Link to={props.to} className="text-xs font-medium text-success-foreground hover:underline">
        {props.linkLabel}
      </Link>
    </div>
  );
}
