import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api } from '../api/apiClient';
import { BottomNav, MobileHeader } from '../shell/MobileChrome';
import { Sidebar } from '../shell/Sidebar';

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
      <Sidebar urgentCount={urgentCount} openOffers={counts?.openOffers ?? 0} />
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <MobileHeader />
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-5 md:px-8 md:py-7">
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
