import { OfferCard, suggestedCounterText } from '../offers/OfferCard';
import { useOffersPage } from '../offers/useOffersPage';
import { LoadError } from '../ui/LoadError';
import { PageHeader } from '../ui/PageHeader';
import { Alert } from '@/ui/alert';
import { Card } from '@/ui/card';

export function OffersPage() {
  const page = useOffersPage();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Offers & Decision Cards"
        description="Net payout after channel fees, profit vs. cost, canned local replies, and 1-of-1 mutex accept."
      />
      {page.banner && (
        <Alert>{page.banner}</Alert>
      )}
      <LoadError error={page.loadError} />
      <OfferList page={page} />
    </div>
  );
}

function OfferList({ page }: { page: ReturnType<typeof useOffersPage> }) {
  if (page.isLoading) return <p className="text-sm text-muted-foreground">Loading active offers...</p>;
  if (page.loadError) return null;
  if (page.offers.length === 0) {
    return (
      <Card tone="empty" padding="xl">
        No open buyer offers right now.
      </Card>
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
