import { apiRequest } from './request';
import type { DashboardCounts, ManualTask, OfferWithCard, ReservationEntry, SaleConflict } from './types';

export const operationsApi = {
  getDashboard: () => apiRequest<DashboardCounts>('/api/dashboard'),
  listTasks: (status: 'open' | 'completed' | 'all' = 'open') =>
    apiRequest<{ tasks: ManualTask[] }>(`/api/tasks?status=${status}`),
  completeTask: (taskId: string, submittedExternalUrl?: string) =>
    apiRequest<{ reconciled: boolean }>(`/api/tasks/${encodeURIComponent(taskId)}/complete`, {
      method: 'POST',
      body: JSON.stringify(submittedExternalUrl ? { submittedExternalUrl } : {}),
    }),
  listConflicts: () => apiRequest<{ conflicts: SaleConflict[] }>('/api/conflicts?onlyOpen=true'),
  resolveConflict: (conflictId: string, resolutionNote: string) =>
    apiRequest<{ resolved: boolean }>(`/api/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolutionNote }),
    }),
  listOffers: () => apiRequest<{ offers: OfferWithCard[] }>('/api/offers?onlyActive=true'),
  respondOffer: (
    threadId: string,
    body: {
      expectedVersion: number;
      decision: 'accept' | 'counter' | 'decline';
      counterCents?: number | undefined;
      rationale?: string;
    },
  ) =>
    apiRequest<{ threadId: string; decision: string; reservationId?: string }>(
      `/api/offers/${encodeURIComponent(threadId)}/respond`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  listReservations: () =>
    apiRequest<{ reservations: ReservationEntry[] }>('/api/reservations?onlyActive=true'),
  startLocalPickup: (body: {
    itemId: string;
    channel: string;
    agreedPriceCents: number;
    buyerLabel: string;
    holdMinutes?: number;
  }) =>
    apiRequest<{ reservationId: string }>('/api/reservations/local-pickup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  releaseReservation: (reservationId: string) =>
    apiRequest<{ released: boolean }>(
      `/api/reservations/${encodeURIComponent(reservationId)}/release`,
      { method: 'POST' },
    ),
  sendTestNotification: () =>
    apiRequest<{ sent: boolean; topic: string }>('/api/notifications/test', { method: 'POST' }),
};
