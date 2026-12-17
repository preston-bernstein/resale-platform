import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../api/apiClient';

export function useActionQueue() {
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const { data: counts, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: api.getDashboard });
  const { data: tasksData } = useQuery({
    queryKey: ['tasks', 'open'],
    queryFn: () => api.listTasks('open'),
  });
  const { data: offersData } = useQuery({ queryKey: ['offers'], queryFn: api.listOffers });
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
