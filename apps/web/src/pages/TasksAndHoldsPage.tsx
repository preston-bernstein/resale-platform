import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ExternalLink, RotateCcw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, formatCents } from '../api/apiClient';

export function TasksAndHoldsPage() {
  const { taskId, id } = useParams();
  const qc = useQueryClient();
  const [urlInputs, setUrlInputs] = useState<Record<string, string>>({});
  const [conflictNotes, setConflictNotes] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const { data: tasksData } = useQuery({
    queryKey: ['tasks', 'open'],
    queryFn: () => api.listTasks('open'),
  });
  const { data: resData } = useQuery({
    queryKey: ['reservations'],
    queryFn: api.listReservations,
  });
  const { data: confData } = useQuery({
    queryKey: ['conflicts'],
    queryFn: api.listConflicts,
  });

  const completeMut = useMutation({
    mutationFn: (params: { taskId: string; url?: string }) =>
      api.completeTask(params.taskId, params.url),
    onSuccess: () => {
      setToast('Task completed and reconciled.');
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: Error) => setToast(`Error: ${err.message}`),
  });

  const releaseMut = useMutation({
    mutationFn: (reservationId: string) => api.releaseReservation(reservationId),
    onSuccess: () => {
      setToast('Reservation released and online listings resumed.');
      void qc.invalidateQueries({ queryKey: ['reservations'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: Error) => setToast(`Error: ${err.message}`),
  });

  const resolveMut = useMutation({
    mutationFn: (params: { id: string; note: string }) =>
      api.resolveConflict(params.id, params.note),
    onSuccess: () => {
      setToast('Double-sale conflict marked resolved.');
      void qc.invalidateQueries({ queryKey: ['conflicts'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: Error) => setToast(`Error: ${err.message}`),
  });

  const tasks = (tasksData?.tasks ?? []).filter((t) => !taskId || t.id === taskId);
  const reservations = (resData?.reservations ?? []).filter((r) => !id || r.id === id);
  const conflicts = confData?.conflicts ?? [];

  async function copyText(label: string, value: string) {
    await navigator.clipboard?.writeText(value);
    setToast(`Copied ${label} to clipboard`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tasks, Holds & Conflicts</h1>
        <p className="text-sm text-slate-600">
          Tier-2 Copy Kits, urgent manual delists, 1-of-1 local pickup holds, and double-sale conflicts.
        </p>
      </div>

      {toast && (
        <div className="rounded-lg bg-slate-900 text-white px-4 py-2.5 text-sm">{toast}</div>
      )}

      {conflicts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide text-rose-700 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" /> Open Double-Sale Conflicts
          </h2>
          {conflicts.map((c) => (
            <div
              key={c.id}
              className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2.5"
            >
              <div className="font-semibold text-rose-950">{c.item_title}</div>
              <div className="text-xs text-rose-800">
                Won on <strong>{c.winning_channel}</strong> · Conflicting order on{' '}
                <strong>{c.conflicting_channel}</strong> ({c.conflicting_order_ref ?? 'no ref'})
              </div>
              <div className="flex gap-2">
                <input
                  value={conflictNotes[c.id] ?? ''}
                  onChange={(e) =>
                    setConflictNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                  }
                  placeholder="Resolution note (e.g. Refunded buyer)"
                  className="flex-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    resolveMut.mutate({
                      id: c.id,
                      note: conflictNotes[c.id]?.trim() || 'Resolved by operator',
                    })
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-semibold"
                >
                  Resolve
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-800">Manual Tasks & Tier-2 Copy Kits</h2>
        {tasks.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-5 text-sm text-slate-500">
            No open manual tasks.
          </div>
        ) : (
          tasks.map((task) => {
            const snap = task.payload_snapshot;
            const kitTitle = typeof snap['title'] === 'string' ? snap['title'] : task.item_title;
            const kitDesc = typeof snap['description'] === 'string' ? snap['description'] : null;
            const kitPrice = typeof snap['askPriceUsd'] === 'string' ? snap['askPriceUsd'] : null;
            return (
              <article
                key={task.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  task.urgency === 'urgent'
                    ? 'bg-rose-50/70 border-rose-300'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm">{task.item_title}</div>
                    <div className="text-xs text-slate-600">
                      <span className="uppercase font-semibold">{task.task_type}</span> on{' '}
                      <strong>{task.channel}</strong>
                      {kitPrice && <span> · {kitPrice}</span>}
                    </div>
                  </div>
                  {task.external_url && (
                    <a
                      href={task.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Open Listing <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                {task.task_type === 'publish' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyText('title', kitTitle)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-medium hover:bg-slate-200"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Title
                    </button>
                    {kitDesc && (
                      <button
                        type="button"
                        onClick={() => void copyText('description', kitDesc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-medium hover:bg-slate-200"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy Description
                      </button>
                    )}
                    {kitPrice && (
                      <button
                        type="button"
                        onClick={() => void copyText('price', kitPrice)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-xs font-medium hover:bg-slate-200"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy {kitPrice}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {task.task_type === 'publish' && (
                    <input
                      value={urlInputs[task.id] ?? ''}
                      onChange={(e) =>
                        setUrlInputs((prev) => ({ ...prev, [task.id]: e.target.value }))
                      }
                      placeholder="Paste live listing URL (https://...)"
                      className="flex-1 min-w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      completeMut.mutate({
                        taskId: task.id,
                        url: urlInputs[task.id]?.trim() || undefined,
                      })
                    }
                    disabled={completeMut.isPending}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    <Check className="w-3.5 h-3.5" /> Complete & Reconcile
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>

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
                onClick={() => releaseMut.mutate(r.id)}
                disabled={releaseMut.isPending}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Release & Resume Online
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
