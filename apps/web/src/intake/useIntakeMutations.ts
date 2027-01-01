import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type InventoryItem } from '../api/apiClient';
import { fileToBase64 } from '../components/fileToBase64';
import { type IntakeFields, toCreateItemBody } from './useIntakeFields';

type Notify = (message: string) => void;

export function useCreateItem(options: {
  fields: IntakeFields;
  notify: Notify;
  onCreated: (item: InventoryItem) => void;
}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.createItem(toCreateItemBody(options.fields)),
    onSuccess: ({ item }) => {
      options.onCreated(item);
      options.notify(`Created "${item.title}". Snap photos or cross-list below.`);
      void qc.invalidateQueries({ queryKey: ['items'] });
    },
    onError: (err: Error) => options.notify(`Error: ${err.message}`),
  });
}

export function usePhotoUpload(options: { currentId: string | undefined; notify: Notify }) {
  const qc = useQueryClient();
  const { currentId, notify } = options;
  return useMutation({
    mutationFn: async (file: File) => {
      if (!currentId) throw new Error('Create or select an item first');
      const b64 = await fileToBase64(file);
      return api.uploadPhoto(currentId, b64, file.name);
    },
    onSuccess: () => {
      notify('Photo uploaded (EXIF & GPS stripped server-side).');
      void qc.invalidateQueries({ queryKey: ['item', currentId] });
    },
    onError: (err: Error) => notify(`Upload error: ${err.message}`),
  });
}

export function useCrossList(options: {
  currentId: string | undefined;
  selectedChannels: string[];
  notify: Notify;
}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.crossListItem(String(options.currentId), options.selectedChannels),
    onSuccess: (res) => {
      options.notify(
        `Cross-listed! ${res.queuedApiJobs} API job(s) queued, ${res.createdManualTasks.length} Tier-2 Copy Kit(s) created.`,
      );
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: Error) => options.notify(`Cross-list error: ${err.message}`),
  });
}

export function useCatalogLookup(options: {
  code: string;
  notify: Notify;
  onTitle: (title: string) => void;
}) {
  return useMutation({
    mutationFn: () => {
      const cleaned = options.code.trim();
      return /^\d{1,9}$/.test(cleaned)
        ? api.lookupCatalog({ discogsReleaseId: cleaned })
        : api.lookupCatalog({ isbn: cleaned });
    },
    onSuccess: ({ result }) => {
      if (!result) {
        options.notify('No catalog match found.');
        return;
      }
      if (typeof result.title === 'string') options.onTitle(result.title);
      options.notify('Catalog metadata loaded into intake form.');
    },
    onError: (err: Error) => options.notify(`Lookup error: ${err.message}`),
  });
}
