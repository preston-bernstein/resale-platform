import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { DashboardCounts } from '@/shared/api/apiClient';
import { BottomNav, MobileHeader } from '@/app/shell/MobileChrome';
import { Sidebar } from '@/app/shell/Sidebar';
import { getDashboardQueryOptions } from '@/shared/api/operationsApi';

function countUrgent(counts: DashboardCounts | undefined): number {
  if (!counts) return 0;
  return counts.urgentDelistTasks + counts.openConflicts + counts.expiredReservations;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: counts } = useQuery({
    ...getDashboardQueryOptions(),
    refetchInterval: 30_000,
  });

  const urgentCount = countUrgent(counts);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background text-foreground">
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
