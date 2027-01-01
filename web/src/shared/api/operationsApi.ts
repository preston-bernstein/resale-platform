import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from './request';
import {
  completedSchema,
  conflictsSchema,
  dashboardSchema,
  notificationSchema,
  offersSchema,
  releasedSchema,
  reservationsSchema,
  resolvedSchema,
  respondSchema,
  tasksSchema,
} from './types';

export const operationsApi = {
  getDashboard: () => apiRequest('/api/dashboard', dashboardSchema),
  listTasks: (status: 'open' | 'completed' | 'all' = 'open') =>
    apiRequest(`/api/tasks?status=${status}`, tasksSchema),
  completeTask: (taskId: string, submittedExternalUrl?: string) =>
    apiRequest(`/api/tasks/${encodeURIComponent(taskId)}/complete`, completedSchema, {
      method: 'POST',
      body: JSON.stringify(submittedExternalUrl ? { submittedExternalUrl } : {}),
    }),
  listConflicts: () => apiRequest('/api/conflicts?onlyOpen=true', conflictsSchema),
  resolveConflict: (conflictId: string, resolutionNote: string) =>
    apiRequest(`/api/conflicts/${encodeURIComponent(conflictId)}/resolve`, resolvedSchema, {
      method: 'POST',
      body: JSON.stringify({ resolutionNote }),
    }),
  listOffers: () => apiRequest('/api/offers?onlyActive=true', offersSchema),
  respondOffer: (
    threadId: string,
    body: {
      expectedVersion: number;
      decision: 'accept' | 'counter' | 'decline';
      counterCents?: number | undefined;
      rationale?: string;
    },
  ) =>
    apiRequest(
      `/api/offers/${encodeURIComponent(threadId)}/respond`, respondSchema,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  listReservations: () =>
    apiRequest('/api/reservations?onlyActive=true', reservationsSchema),
  releaseReservation: (reservationId: string) =>
    apiRequest(
      `/api/reservations/${encodeURIComponent(reservationId)}/release`, releasedSchema,
      { method: 'POST' },
    ),
  sendTestNotification: () =>
    apiRequest('/api/notifications/test', notificationSchema, { method: 'POST' }),
};

export const getDashboardQueryOptions = () =>
  queryOptions({ queryKey: ['dashboard'], queryFn: operationsApi.getDashboard });

export const getOpenTasksQueryOptions = () =>
  queryOptions({ queryKey: ['tasks', 'open'], queryFn: () => operationsApi.listTasks('open') });

export const getOffersQueryOptions = () =>
  queryOptions({ queryKey: ['offers'], queryFn: operationsApi.listOffers });

export const getReservationsQueryOptions = () =>
  queryOptions({ queryKey: ['reservations'], queryFn: operationsApi.listReservations });

/** The key every task list starts with, so one invalidation refreshes them all. */
export const getTaskListsQueryKey = () => getOpenTasksQueryOptions().queryKey.slice(0, 1);
