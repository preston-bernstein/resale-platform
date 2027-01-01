import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type InventoryItem } from '../api/apiClient';
import { draftTitle } from '../components/drafts';
import { useUploadQueue } from './useUploadQueue';

function useNewDraft(onCreated: (item: InventoryItem) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (category: InventoryItem['category']) =>
      api.createItem({ title: draftTitle(new Date()), category }),
    onSuccess: ({ item }) => {
      onCreated(item);
      void qc.invalidateQueries({ queryKey: ['items'] });
    },
  });
}

export function useCaptureSession() {
  const [item, setItem] = useState<InventoryItem | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<InventoryItem['category']>('general');
  const { data } = useQuery({ queryKey: ['items', search], queryFn: () => api.listItems(search) });
  const draft = useNewDraft(setItem);
  const queue = useUploadQueue();

  return {
    item,
    search,
    setSearch,
    category,
    setCategory,
    matches: data?.items ?? [],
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
