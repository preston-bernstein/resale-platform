import { RotateCcw } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { formatCents } from '@/shared/lib/format';
import type { ReservationEntry } from '@/shared/api/apiClient';

interface ReservationsSectionProps {
  reservations: ReservationEntry[];
  onRelease: (id: string) => void;
  releasing: boolean;
}

export function ReservationsSection({ reservations, onRelease, releasing }: ReservationsSectionProps) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground">Active Local Pickup Holds</h2>
      {reservations.length === 0 ? (
        <Card tone="empty" padding="lg">
          No active reservations.
        </Card>
      ) : (
        reservations.map((r) => (
          <Card key={r.id} arrange="row">
            <div>
              <div className="font-semibold text-sm">{r.item_title}</div>
              <div className="text-xs text-muted-foreground">
                {r.channel} · {r.buyer_label ?? 'Buyer'} · {formatCents(r.agreed_price_cents)} ·
                Expires {new Date(r.expires_at).toLocaleString()}
              </div>
            </div>
            <Button variant="warning" size="sm" onClick={() => onRelease(r.id)} disabled={releasing}>
              <RotateCcw className="w-3.5 h-3.5" /> Release & Resume Online
            </Button>
          </Card>
        ))
      )}
    </section>
  );
}
