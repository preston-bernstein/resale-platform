import { queryOptions } from '@tanstack/react-query';
import { api } from '@/shared/api/apiClient';

export const getConflictsQueryOptions = () =>
  queryOptions({ queryKey: ['conflicts'], queryFn: api.listConflicts });
