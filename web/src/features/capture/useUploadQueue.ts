import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { api } from '@/shared/api/apiClient';
import { fileToBase64 } from '@/shared/lib/fileToBase64';
import { getItemQueryOptions } from '@/shared/api/inventoryApi';

export interface Upload {
  key: number;
  itemId: string;
  file: File;
  status: 'Waiting' | 'Uploaded' | 'Failed';
  error?: string | undefined;
}

/**
 * Sends photos one at a time so a phone never holds many encoded files at once. Each entry keeps its
 * own item id, so moving to the next item does not redirect uploads that are still waiting.
 */
export function useUploadQueue() {
  const qc = useQueryClient();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const chain = useRef(Promise.resolve());
  const nextKey = useRef(0);

  const patch = (key: number, change: Partial<Upload>) =>
    setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ...change } : u)));

  const send = async (upload: Upload) => {
    try {
      await api.uploadPhoto(upload.itemId, await fileToBase64(upload.file), upload.file.name);
      patch(upload.key, { status: 'Uploaded' });
      void qc.invalidateQueries({ queryKey: getItemQueryOptions(upload.itemId).queryKey });
    } catch (err) {
      patch(upload.key, { status: 'Failed', error: (err as Error).message });
    }
  };

  const schedule = (upload: Upload) => {
    chain.current = chain.current.then(() => send(upload));
  };

  const add = (itemId: string, files: File[]) => {
    const added = files.map((file) => ({
      key: nextKey.current++,
      itemId,
      file,
      status: 'Waiting' as const,
    }));
    setUploads((prev) => [...prev, ...added]);
    added.forEach(schedule);
  };

  const retry = (upload: Upload) => {
    patch(upload.key, { status: 'Waiting', error: undefined });
    schedule(upload);
  };

  return { uploads, add, retry };
}
