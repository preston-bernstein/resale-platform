import { AlertTriangle, CheckCircle2, Clock, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { DashboardCounts } from '../../api/apiClient';

type Tone = 'ok' | 'warn' | 'danger';

const STAT_CARDS = [
  { to: '/tasks', label: 'Urgent Delists', key: 'urgentDelistTasks', alert: 'danger', Icon: AlertTriangle },
  { to: '/offers', label: 'Open Offers', key: 'openOffers', alert: 'warn', Icon: Inbox },
  { to: '/tasks', label: 'Expired Holds', key: 'expiredReservations', alert: 'warn', Icon: Clock },
  { to: '/channels', label: 'Degraded Channels', key: 'degradedChannels', alert: 'danger', Icon: CheckCircle2 },
] as const satisfies ReadonlyArray<{
  to: string;
  label: string;
  key: keyof DashboardCounts;
  alert: Tone;
  Icon: typeof Inbox;
}>;

const TONE_CLASS: Record<Tone, string> = {
  danger: 'border-rose-200 bg-rose-50 text-rose-900',
  warn: 'border-amber-200 bg-amber-50 text-amber-900',
  ok: 'border-slate-200 bg-white text-slate-900',
};

interface StatCardsProps {
  counts: DashboardCounts | undefined;
  isLoading: boolean;
}

export function StatCards({ counts, isLoading }: StatCardsProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {STAT_CARDS.map(({ to, label, key, alert, Icon }) => {
        const count = counts?.[key] ?? 0;
        return (
          <StatCard
            key={label}
            to={to}
            label={label}
            value={isLoading ? '…' : String(count)}
            tone={count > 0 ? alert : 'ok'}
            icon={<Icon className="w-4 h-4" />}
          />
        );
      })}
    </div>
  );
}

interface StatCardProps {
  to: string;
  label: string;
  value: string;
  tone: Tone;
  icon: React.ReactNode;
}

function StatCard({ to, label, value, tone, icon }: StatCardProps) {
  return (
    <Link to={to} className={`rounded-xl border p-4 transition hover:shadow-sm ${TONE_CLASS[tone]}`}>
      <div className="flex items-center justify-between text-xs opacity-75">
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold">{value}</div>
    </Link>
  );
}
