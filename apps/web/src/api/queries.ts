import { queryOptions } from '@tanstack/react-query';
import { api } from './apiClient';

/** Every query, so each key and its request stay together beside the API calls. */
export const getDashboardQueryOptions = () =>
  queryOptions({ queryKey: ['dashboard'], queryFn: api.getDashboard });

export const getOpenTasksQueryOptions = () =>
  queryOptions({ queryKey: ['tasks', 'open'], queryFn: () => api.listTasks('open') });

export const getOffersQueryOptions = () =>
  queryOptions({ queryKey: ['offers'], queryFn: api.listOffers });

export const getChannelsQueryOptions = () =>
  queryOptions({ queryKey: ['channels'], queryFn: api.listChannels });

export const getItemsQueryOptions = () =>
  queryOptions({ queryKey: ['items'], queryFn: () => api.listItems() });

export const getItemQueryOptions = (id: string | undefined) =>
  queryOptions({
    queryKey: ['item', id],
    queryFn: () => api.getItem(String(id)),
    enabled: Boolean(id),
  });

export const getLocationsQueryOptions = () =>
  queryOptions({ queryKey: ['locations'], queryFn: api.listLocations });

export const getReservationsQueryOptions = () =>
  queryOptions({ queryKey: ['reservations'], queryFn: api.listReservations });

export const getConflictsQueryOptions = () =>
  queryOptions({ queryKey: ['conflicts'], queryFn: api.listConflicts });
