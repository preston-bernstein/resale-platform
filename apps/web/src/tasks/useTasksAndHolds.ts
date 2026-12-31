import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/apiClient';
import { getOpenTasksQueryOptions } from '../api/queries';
import { writeClipboard } from '../components/clipboard';

type Notify = (message: string) => void;

function useCompleteTask(setToast: Notify) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { taskId: string; url?: string | undefined }) => api.completeTask(params.taskId, params.url),
    onSuccess: () => {
      setToast('Task completed and reconciled.');
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: Error) => setToast(`Error: ${err.message}`),
  });
}

function useReleaseReservation(setToast: Notify) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reservationId: string) => api.releaseReservation(reservationId),
    onSuccess: () => {
      setToast('Reservation released and online listings resumed.');
      void qc.invalidateQueries({ queryKey: ['reservations'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: Error) => setToast(`Error: ${err.message}`),
  });
}

function useResolveConflict(setToast: Notify) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { id: string; note: string }) => api.resolveConflict(params.id, params.note),
    onSuccess: () => {
      setToast('Double-sale conflict marked resolved.');
      void qc.invalidateQueries({ queryKey: ['conflicts'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: Error) => setToast(`Error: ${err.message}`),
  });
}

function useKeyedText() {
  const [values, setValues] = useState<Record<string, string>>({});
  const setValue = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  return { values, setValue };
}

export function useTasksAndHolds() {
  const { taskId, id } = useParams();
  const urls = useKeyedText();
  const notes = useKeyedText();
  const [toast, setToast] = useState<string | null>(null);
  const { data: tasksData } = useQuery(getOpenTasksQueryOptions());
  const { data: resData } = useQuery({ queryKey: ['reservations'], queryFn: api.listReservations });
  const { data: confData } = useQuery({ queryKey: ['conflicts'], queryFn: api.listConflicts });
  const completeMut = useCompleteTask(setToast);
  const releaseMut = useReleaseReservation(setToast);
  const resolveMut = useResolveConflict(setToast);

  return {
    toast,
    urls,
    notes,
    tasks: (tasksData?.tasks ?? []).filter((t) => !taskId || t.id === taskId),
    reservations: (resData?.reservations ?? []).filter((r) => !id || r.id === id),
    conflicts: confData?.conflicts ?? [],
    completeTask: completeMut.mutate,
    completing: completeMut.isPending,
    releaseReservation: releaseMut.mutate,
    releasing: releaseMut.isPending,
    resolveConflict: resolveMut.mutate,
    copyText: async (label: string, value: string) => {
      await writeClipboard(value);
      setToast(`Copied ${label} to clipboard`);
    },
  };
}

/** @public */
export type TasksAndHolds = ReturnType<typeof useTasksAndHolds>;
