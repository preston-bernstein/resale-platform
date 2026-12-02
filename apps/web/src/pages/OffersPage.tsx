import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, Copy, X } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, formatCents, parseUsdToCents } from '../api/apiClient';

export function OffersPage() {
  const { threadId } = useParams();
  const qc = useQueryClient();
  const [counterInputs, setCounterInputs] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ['offers'], queryFn: api.listOffers });

  const respondMut = useMutation({
    mutationFn: (params: {
      threadId: string;
      expectedVersion: number;
      decision: 'accept' | 'counter' | 'decline';
      counterCents?: number;
    }) =>
      api.respondOffer(params.threadId, {
        expectedVersion: params.expectedVersion,
        decision: params.decision,
        counterCents: params.counterCents,
      }),
    onSuccess: (res) => {
      setBanner(
        res.reservationId
          ? `Offer accepted! Acquired 1-of-1 hold (${res.reservationId}).`
          : `Offer decision "${res.decision}" recorded.`,
      );
      void qc.invalidateQueries({ queryKey: ['offers'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['reservations'] });
    },
    onError: (err: Error) => setBanner(`Error: ${err.message}`),
  });

  const offers = (data?.offers ?? []).filter((o) => !threadId || o.thread.id === threadId);

  async function copyReply(id: string, text: string) {
    await navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Offers & Decision Cards</h1>
        <p className="text-sm text-slate-600">
          Net payout after channel fees, profit vs. cost, canned local replies, and 1-of-1 mutex accept.
        </p>
      </div>

      {banner && (
        <div className="rounded-lg bg-slate-900 text-white px-4 py-2.5 text-sm">{banner}</div>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading active offers...</p>
      ) : offers.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
          No open buyer offers right now.
        </div>
      ) : (
        <div className="space-y-4">
          {offers.map(({ thread, decisionCard: card }) => {
            const counterRaw =
              counterInputs[thread.id] ??
              (card?.suggestedCounterCents ? (card.suggestedCounterCents / 100).toFixed(2) : '');
            return (
              <article
                key={thread.id}
                className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs"
              >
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

                {card && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 rounded-lg p-3 text-xs">
                    <div>
                      <div className="text-slate-500">Buyer Offer</div>
                      <div className="font-bold text-sm">{formatCents(card.offerGrossCents)}</div>
                    </div>
                    <div>
                      <div className="text-slate-500">Est. Fees</div>
                      <div className="font-semibold text-sm text-slate-700">
                        -{formatCents(card.channelFeeCents)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Net Payout</div>
                      <div className="font-bold text-sm text-emerald-700">
                        {formatCents(card.estimatedNetCents)}
                      </div>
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
                )}

                {card?.nonBindingWarning && (
                  <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    Non-binding channel — hold item until payment or cash pickup is confirmed.
                  </div>
                )}

                {card?.cannedLocalReply && (
                  <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs">
                    <span className="text-slate-700 italic">"{card.cannedLocalReply}"</span>
                    <button
                      type="button"
                      onClick={() => void copyReply(thread.id, card.cannedLocalReply!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white border border-slate-300 font-medium shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedId === thread.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      respondMut.mutate({
                        threadId: thread.id,
                        expectedVersion: thread.version,
                        decision: 'accept',
                      })
                    }
                    disabled={respondMut.isPending}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    <Check className="w-4 h-4" /> Accept & Hold
                  </button>

                  <div className="flex items-center gap-1">
                    <input
                      aria-label="Counter price USD"
                      inputMode="decimal"
                      value={counterRaw}
                      onChange={(e) =>
                        setCounterInputs((prev) => ({ ...prev, [thread.id]: e.target.value }))
                      }
                      placeholder="Counter $"
                      className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const cents = parseUsdToCents(counterRaw);
                        if (cents === undefined) return;
                        respondMut.mutate({
                          threadId: thread.id,
                          expectedVersion: thread.version,
                          decision: 'counter',
                          counterCents: cents,
                        });
                      }}
                      disabled={respondMut.isPending}
                      className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                    >
                      Counter
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      respondMut.mutate({
                        threadId: thread.id,
                        expectedVersion: thread.version,
                        decision: 'decline',
                      })
                    }
                    disabled={respondMut.isPending}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50"
                  >
                    <X className="w-3.5 h-3.5" /> Decline
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
