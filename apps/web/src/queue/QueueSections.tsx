import { Link } from 'react-router-dom';
import { formatCents, type ManualTask, type OfferWithCard } from '../api/apiClient';

const SECTION_CLASS = 'bg-white rounded-xl border border-slate-200 p-4 space-y-3';

const OFFER_PREVIEW_LIMIT = 5;

export function UrgentTasksSection({ tasks }: { tasks: ManualTask[] }) {
  return (
    <section className={SECTION_CLASS}>
      <SectionHeader title="Urgent Tier-2 Delist Tasks" to="/tasks" linkLabel="View all tasks" />
      {tasks.length === 0 ? (
        <p className="text-sm text-slate-500">All clear — no urgent manual delists pending.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {tasks.map((t) => (
            <li key={t.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-medium text-sm">{t.item_title}</div>
                <div className="text-xs text-rose-600 font-medium">
                  Delist from {t.channel} immediately
                </div>
              </div>
              <Link
                to={`/tasks/${t.id}`}
                className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
              >
                Open
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ActiveOffersSection({ offers }: { offers: OfferWithCard[] }) {
  return (
    <section className={SECTION_CLASS}>
      <SectionHeader title="Active Offers" to="/offers" linkLabel="Open inbox" />
      {offers.length === 0 ? (
        <p className="text-sm text-slate-500">No active buyer offers waiting for review.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {offers.slice(0, OFFER_PREVIEW_LIMIT).map((offer) => (
            <OfferRow key={offer.thread.id} offer={offer} />
          ))}
        </ul>
      )}
    </section>
  );
}

function OfferRow({ offer }: { offer: OfferWithCard }) {
  const { thread, decisionCard } = offer;
  return (
    <li className="py-2.5 flex items-center justify-between gap-2">
      <div>
        <div className="font-medium text-sm">{thread.item_title}</div>
        <div className="text-xs text-slate-500">
          {thread.channel} · {thread.buyer_handle} · Offer{' '}
          <span className="font-semibold text-slate-800">
            {formatCents(thread.latest_buyer_offer_cents)}
          </span>
          {decisionCard && <span> · Est. Net {formatCents(decisionCard.estimatedNetCents)}</span>}
        </div>
      </div>
      <Link
        to={`/offers/${thread.id}`}
        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
      >
        Review
      </Link>
    </li>
  );
}

function SectionHeader(props: { title: string; to: string; linkLabel: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="font-semibold text-sm text-slate-800">{props.title}</h2>
      <Link to={props.to} className="text-xs font-medium text-emerald-700 hover:underline">
        {props.linkLabel}
      </Link>
    </div>
  );
}
