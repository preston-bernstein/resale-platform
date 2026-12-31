import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api/apiClient';
import { getDashboardQueryOptions, getOffersQueryOptions, getOpenTasksQueryOptions } from '../api/queries';

export function useActionQueue() {
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const { data: counts, isLoading } = useQuery(getDashboardQueryOptions());
  const { data: tasksData } = useQuery(getOpenTasksQueryOptions());
  const { data: offersData } = useQuery(getOffersQueryOptions());
  const testPush = useMutation({
    mutationFn: api.sendTestNotification,
    onSuccess: (res) => setPushStatus(`Test push delivered to topic "${res.topic}"`),
    onError: (err: Error) => setPushStatus(`Push failed: ${err.message}`),
  });

  return {
    counts,
    isLoading,
    pushStatus,
    testPush,
    urgentTasks: (tasksData?.tasks ?? []).filter((t) => t.urgency === 'urgent'),
    openOffers: offersData?.offers ?? [],
  };
}
