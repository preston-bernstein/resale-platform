import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '@/shared/api/apiClient';
import { writeClipboard } from '@/shared/lib/clipboard';
import { getDashboardQueryOptions, getOpenTasksQueryOptions, getReservationsQueryOptions, getTaskListsQueryKey } from '@/shared/api/operationsApi';
import { getConflictsQueryOptions } from './api';

type Notify = (message: string) => void;

export function useTasksAndHolds() {
  const { taskId, id } = useParams();
  const urls = useKeyedText();
  const notes = useKeyedText();
  const [toast, setToast] = useState<string | null>(null);
  const tasks = useQuery(getOpenTasksQueryOptions());
  const reservations = useQuery(getReservationsQueryOptions());
  const conflicts = useQuery(getConflictsQueryOptions());
  const completeMut = useCompleteTask(setToast);
  const releaseMut = useReleaseReservation(setToast);
  const resolveMut = useResolveConflict(setToast);

  return {
    toast,
    loadError: tasks.error ?? reservations.error ?? conflicts.error,
    urls,
    notes,
    tasks: (tasks.data?.tasks ?? []).filter((t) => !taskId || t.id === taskId),
    reservations: (reservations.data?.reservations ?? []).filter((r) => !id || r.id === id),
    conflicts: conflicts.data?.conflicts ?? [],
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

function useCompleteTask(setToast: Notify) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { taskId: string; url?: string | undefined }) => api.completeTask(params.taskId, params.url),
    onSuccess: () => {
      setToast('Task completed and reconciled.');
      void qc.invalidateQueries({ queryKey: getTaskListsQueryKey() });
      void qc.invalidateQueries({ queryKey: getDashboardQueryOptions().queryKey });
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
      void qc.invalidateQueries({ queryKey: getReservationsQueryOptions().queryKey });
      void qc.invalidateQueries({ queryKey: getDashboardQueryOptions().queryKey });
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
      void qc.invalidateQueries({ queryKey: getConflictsQueryOptions().queryKey });
      void qc.invalidateQueries({ queryKey: getDashboardQueryOptions().queryKey });
    },
    onError: (err: Error) => setToast(`Error: ${err.message}`),
  });
}

function useKeyedText() {
  const [values, setValues] = useState<Record<string, string>>({});
  const setValue = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  return { values, setValue };
}
