import { RotateCcw } from 'lucide-react';
import { formatCents, type ReservationEntry } from '../../api/apiClient';

interface ReservationsSectionProps {
  reservations: ReservationEntry[];
  onRelease: (id: string) => void;
  releasing: boolean;
}

export function ReservationsSection({ reservations, onRelease, releasing }: ReservationsSectionProps) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-800">Active Local Pickup Holds</h2>
      {reservations.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-5 text-sm text-slate-500">
          No active reservations.
        </div>
      ) : (
        reservations.map((r) => (
          <div
            key={r.id}
            className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <div className="font-semibold text-sm">{r.item_title}</div>
              <div className="text-xs text-slate-500">
                {r.channel} · {r.buyer_label ?? 'Buyer'} · {formatCents(r.agreed_price_cents)} ·
                Expires {new Date(r.expires_at).toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onRelease(r.id)}
              disabled={releasing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Release & Resume Online
            </button>
          </div>
        ))
      )}
    </section>
  );
}
