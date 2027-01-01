import { queryOptions } from '@tanstack/react-query';
import { api } from '@/shared/api/apiClient';

export const getLocationsQueryOptions = () =>
  queryOptions({ queryKey: ['locations'], queryFn: api.listLocations });
