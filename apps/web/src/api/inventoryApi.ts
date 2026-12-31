import { apiRequest } from './request';
import type { InventoryItem, ItemPhoto, LocationEntry } from './types';

export const inventoryApi = {
  listItems: (search?: string) =>
    apiRequest<{ items: InventoryItem[] }>(
      `/api/items${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    ),
  getItem: (id: string) =>
    apiRequest<{ item: InventoryItem; photos: ItemPhoto[] }>(`/api/items/${encodeURIComponent(id)}`),
  createItem: (body: Record<string, unknown>) =>
    apiRequest<{ item: InventoryItem }>('/api/items', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  uploadPhoto: (itemId: string, dataBase64: string, altTag?: string) =>
    apiRequest<{ photo: ItemPhoto }>(`/api/items/${encodeURIComponent(itemId)}/photos`, {
      method: 'POST',
      body: JSON.stringify({ dataBase64, altTag }),
    }),
  listLocations: () => apiRequest<{ locations: LocationEntry[] }>('/api/locations'),
  lookupCatalog: (params: { isbn?: string; discogsReleaseId?: string }) => {
    const q = params.isbn
      ? `isbn=${encodeURIComponent(params.isbn)}`
      : `discogsReleaseId=${encodeURIComponent(params.discogsReleaseId ?? '')}`;
    return apiRequest<{ kind: string; result: Record<string, unknown> | null }>(
      `/api/catalog/lookup?${q}`,
    );
  },
  crossListItem: (itemId: string, channels: string[]) =>
    apiRequest<{ queuedApiJobs: number; createdManualTasks: string[] }>(
      `/api/items/${encodeURIComponent(itemId)}/cross-list`,
      { method: 'POST', body: JSON.stringify({ channels }) },
    ),
  markItemSold: (
    itemId: string,
    body: { winningChannel: string; salePriceCents: number; saleDate: string; externalOrderRef: string },
  ) =>
    apiRequest<{ outcome: string }>(`/api/items/${encodeURIComponent(itemId)}/mark-sold`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  ingestSaleEmail: (body: { messageId: string; from: string; subject: string; text: string }) =>
    apiRequest<{ status: string; matchedItemId?: string }>('/api/listings/email-sale-ingest', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getCsvExportUrl: (format: 'generic' | 'poshmark' | 'fb_commerce', status = 'all') =>
    `/api/listings/export.csv?format=${encodeURIComponent(format)}&status=${encodeURIComponent(status)}`,
};
