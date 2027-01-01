import { queryOptions } from '@tanstack/react-query';
import { api } from '@/shared/api/apiClient';
import { getItemsQueryOptions } from '@/shared/api/inventoryApi';

/** Sits under the item list key, so a new item refreshes the search too. */
export const getItemSearchQueryOptions = (search: string) =>
  queryOptions({
    queryKey: [...getItemsQueryOptions().queryKey, search],
    queryFn: () => api.listItems(search),
  });
