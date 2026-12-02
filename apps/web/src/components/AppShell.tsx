import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Camera,
  CheckSquare,
  ExternalLink,
  Inbox,
  Plug,
  Tag,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { api } from '../api/apiClient';

const NOCODB_URL = import.meta.env.VITE_NOCODB_URL || 'http://127.0.0.1:8080';

const NAV_ITEMS = [
  { to: '/', label: 'Queue', icon: Bell, end: true },
  { to: '/intake', label: 'Intake', icon: Camera, end: false },
  { to: '/offers', label: 'Offers', icon: Inbox, end: false },
  { to: '/tasks', label: 'Tasks', icon: CheckSquare, end: false },
  { to: '/channels', label: 'Channels', icon: Plug, end: false },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { data: counts } = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.getDashboard,
    refetchInterval: 30_000,
  });

  const urgentCount =
    (counts?.urgentDelistTasks ?? 0) +
    (counts?.openConflicts ?? 0) +
    (counts?.expiredReservations ?? 0);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 text-slate-900">
      <aside className="hidden md:flex md:w-60 md:flex-col bg-slate-900 text-slate-100 p-4 gap-6 shrink-0">
        <div className="flex items-center gap-2.5 px-2 pt-1">
          <div className="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center text-slate-950">
            <Tag className="w-4 h-4" />
          </div>
          <div>
            <div className="font-semibold text-sm leading-tight">Resale Operator</div>
            <div className="text-xs text-slate-400">Homelab Companion</div>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4" />
                {label}
              </span>
              {to === '/' && urgentCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-rose-500 text-white">
                  {urgentCount}
                </span>
              )}
              {to === '/offers' && (counts?.openOffers ?? 0) > 0 && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-500 text-slate-950">
                  {counts?.openOffers}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto pt-4 border-t border-slate-800">
          <a
            href={NOCODB_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800 transition"
          >
            <span>Open NocoDB Inventory</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <header className="md:hidden sticky top-0 z-20 bg-slate-900 text-white px-4 py-3 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-emerald-400" />
            <span className="font-semibold text-sm">Resale Operator</span>
          </div>
          <a
            href={NOCODB_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-slate-300 bg-slate-800 px-2.5 py-1 rounded-md"
          >
            NocoDB <ExternalLink className="w-3 h-3" />
          </a>
        </header>

        <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-5 md:px-8 md:py-7">
          {children}
        </main>
      </div>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 grid grid-cols-5">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center py-2.5 text-[11px] font-medium ${
                isActive ? 'text-emerald-600' : 'text-slate-500'
              }`
            }
          >
            <Icon className="w-5 h-5 mb-0.5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
