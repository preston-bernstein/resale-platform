import { queryOptions } from '@tanstack/react-query';
import { api } from './apiClient';

/** Queries more than one screen reads, so the key and the request stay together. */
export const getDashboardQueryOptions = () =>
  queryOptions({ queryKey: ['dashboard'], queryFn: api.getDashboard });

export const getOpenTasksQueryOptions = () =>
  queryOptions({ queryKey: ['tasks', 'open'], queryFn: () => api.listTasks('open') });

export const getOffersQueryOptions = () =>
  queryOptions({ queryKey: ['offers'], queryFn: api.listOffers });
