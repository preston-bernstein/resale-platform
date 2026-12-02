import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Inbox,
  ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatCents } from '../api/apiClient';

export function ActionQueuePage() {
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const { data: counts, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.getDashboard,
  });
  const { data: tasksData } = useQuery({
    queryKey: ['tasks', 'open'],
    queryFn: () => api.listTasks('open'),
  });
  const { data: offersData } = useQuery({
    queryKey: ['offers'],
    queryFn: api.listOffers,
  });

  const testPush = useMutation({
    mutationFn: api.sendTestNotification,
    onSuccess: (res) => setPushStatus(`Test push delivered to topic "${res.topic}"`),
    onError: (err: Error) => setPushStatus(`Push failed: ${err.message}`),
  });

  const urgentTasks = (tasksData?.tasks ?? []).filter((t) => t.urgency === 'urgent');
  const openOffers = offersData?.offers ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Action Queue</h1>
          <p className="text-sm text-slate-600">
            Urgent delists, buyer offers, local holds, and channel alerts in one place.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/intake"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
          >
            <Camera className="w-4 h-4" /> Quick Intake
          </Link>
          <button
            type="button"
            onClick={() => testPush.mutate()}
            disabled={testPush.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            <BellRing className="w-4 h-4 text-emerald-600" />
            {testPush.isPending ? 'Sending...' : 'Test ntfy'}
          </button>
        </div>
      </div>

      {pushStatus && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-900">
          {pushStatus}
        </div>
      )}

      {(counts?.openConflicts ?? 0) > 0 && (
        <Link
          to="/tasks"
          className="flex items-center justify-between rounded-xl bg-rose-600 text-white px-4 py-3.5 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <div>
              <div className="font-semibold">
                {counts?.openConflicts} Double-Sale Conflict(s) Require Immediate Attention
              </div>
              <div className="text-xs text-rose-100">Tap to inspect and resolve now</div>
            </div>
          </div>
          <span className="text-xs font-semibold uppercase tracking-wide">Resolve →</span>
        </Link>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          to="/tasks"
          label="Urgent Delists"
          value={isLoading ? '…' : String(counts?.urgentDelistTasks ?? 0)}
          tone={(counts?.urgentDelistTasks ?? 0) > 0 ? 'danger' : 'ok'}
          icon={<AlertTriangle className="w-4 h-4" />}
        />
        <StatCard
          to="/offers"
          label="Open Offers"
          value={isLoading ? '…' : String(counts?.openOffers ?? 0)}
          tone={(counts?.openOffers ?? 0) > 0 ? 'warn' : 'ok'}
          icon={<Inbox className="w-4 h-4" />}
        />
        <StatCard
          to="/tasks"
          label="Expired Holds"
          value={isLoading ? '…' : String(counts?.expiredReservations ?? 0)}
          tone={(counts?.expiredReservations ?? 0) > 0 ? 'warn' : 'ok'}
          icon={<Clock className="w-4 h-4" />}
        />
        <StatCard
          to="/channels"
          label="Degraded Channels"
          value={isLoading ? '…' : String(counts?.degradedChannels ?? 0)}
          tone={(counts?.degradedChannels ?? 0) > 0 ? 'danger' : 'ok'}
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
      </div>

      <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm text-slate-800">Urgent Tier-2 Delist Tasks</h2>
          <Link to="/tasks" className="text-xs font-medium text-emerald-700 hover:underline">
            View all tasks
          </Link>
        </div>
        {urgentTasks.length === 0 ? (
          <p className="text-sm text-slate-500">All clear — no urgent manual delists pending.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {urgentTasks.map((t) => (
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

      <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm text-slate-800">Active Offers</h2>
          <Link to="/offers" className="text-xs font-medium text-emerald-700 hover:underline">
            Open inbox
          </Link>
        </div>
        {openOffers.length === 0 ? (
          <p className="text-sm text-slate-500">No active buyer offers waiting for review.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {openOffers.slice(0, 5).map(({ thread, decisionCard }) => (
              <li key={thread.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-sm">{thread.item_title}</div>
                  <div className="text-xs text-slate-500">
                    {thread.channel} · {thread.buyer_handle} · Offer{' '}
                    <span className="font-semibold text-slate-800">
                      {formatCents(thread.latest_buyer_offer_cents)}
                    </span>
                    {decisionCard && (
                      <span> · Est. Net {formatCents(decisionCard.estimatedNetCents)}</span>
                    )}
                  </div>
                </div>
                <Link
                  to={`/offers/${thread.id}`}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
                >
                  Review
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatCard({
  to,
  label,
  value,
  tone,
  icon,
}: {
  to: string;
  label: string;
  value: string;
  tone: 'ok' | 'warn' | 'danger';
  icon: React.ReactNode;
}) {
  const toneClass =
    tone === 'danger'
      ? 'border-rose-200 bg-rose-50 text-rose-900'
      : tone === 'warn'
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : 'border-slate-200 bg-white text-slate-900';
  return (
    <Link to={to} className={`rounded-xl border p-4 transition hover:shadow-sm ${toneClass}`}>
      <div className="flex items-center justify-between text-xs opacity-75">
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold">{value}</div>
    </Link>
  );
}
