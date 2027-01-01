import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/shared/api/apiClient';
import { getDashboardQueryOptions, getOffersQueryOptions, getOpenTasksQueryOptions } from '@/shared/api/operationsApi';

export function useActionQueue() {
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const dashboard = useQuery(getDashboardQueryOptions());
  const tasks = useQuery(getOpenTasksQueryOptions());
  const offers = useQuery(getOffersQueryOptions());
  const testPush = useMutation({
    mutationFn: api.sendTestNotification,
    onSuccess: (res) => setPushStatus(`Test push delivered to topic "${res.topic}"`),
    onError: (err: Error) => setPushStatus(`Push failed: ${err.message}`),
  });

  return {
    counts: dashboard.data,
    isLoading: dashboard.isLoading,
    loadError: dashboard.error ?? tasks.error ?? offers.error,
    pushStatus,
    testPush,
    urgentTasks: (tasks.data?.tasks ?? []).filter((t) => t.urgency === 'urgent'),
    openOffers: offers.data?.offers ?? [],
  };
}
