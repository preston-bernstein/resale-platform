import { OfferCard, suggestedCounterText } from '../offers/OfferCard';
import { useOffersPage } from '../offers/useOffersPage';

export function OffersPage() {
  const page = useOffersPage();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Offers & Decision Cards</h1>
        <p className="text-sm text-slate-600">
          Net payout after channel fees, profit vs. cost, canned local replies, and 1-of-1 mutex accept.
        </p>
      </div>
      {page.banner && (
        <div className="rounded-lg bg-slate-900 text-white px-4 py-2.5 text-sm">{page.banner}</div>
      )}
      <OfferList page={page} />
    </div>
  );
}

function OfferList({ page }: { page: ReturnType<typeof useOffersPage> }) {
  if (page.isLoading) return <p className="text-sm text-slate-500">Loading active offers...</p>;
  if (page.offers.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
        No open buyer offers right now.
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {page.offers.map((offer) => {
        const id = offer.thread.id;
        return (
          <OfferCard
            key={id}
            offer={offer}
            counterValue={page.counterInputs[id] ?? suggestedCounterText(offer.decisionCard)}
            onCounterChange={(value) => page.setCounterInput(id, value)}
            copied={page.copiedId === id}
            onCopyReply={(text) => void page.copyReply(id, text)}
            onRespond={page.respond}
            responding={page.responding}
          />
        );
      })}
    </div>
  );
}
