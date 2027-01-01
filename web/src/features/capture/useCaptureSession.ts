import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type InventoryItem } from '@/shared/api/apiClient';
import { draftTitle } from '@/shared/lib/drafts';
import { useUploadQueue } from './useUploadQueue';
import { getItemsQueryOptions } from '@/shared/api/inventoryApi';
import { getItemSearchQueryOptions } from './api';

function useNewDraft(onCreated: (item: InventoryItem) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (category: InventoryItem['category']) =>
      api.createItem({ title: draftTitle(new Date()), category }),
    onSuccess: ({ item }) => {
      onCreated(item);
      void qc.invalidateQueries({ queryKey: getItemsQueryOptions().queryKey });
    },
  });
}

export function useCaptureSession() {
  const [item, setItem] = useState<InventoryItem | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<InventoryItem['category']>('general');
  const { data: found } = useQuery(getItemSearchQueryOptions(search));
  const draft = useNewDraft(setItem);
  const queue = useUploadQueue();

  return {
    item,
    search,
    setSearch,
    category,
    setCategory,
    matches: found?.items ?? [],
    creating: draft.isPending,
    error: draft.error?.message,
    newItem: () => draft.mutate(category),
    pick: setItem,
    next: () => setItem(null),
    addFiles: (files: File[]) => item && queue.add(item.id, files),
    uploads: queue.uploads,
    retry: queue.retry,
  };
}
