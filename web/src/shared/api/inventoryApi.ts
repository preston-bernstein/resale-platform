import { queryOptions } from '@tanstack/react-query';
import { apiRequest } from './request';
import {
  createdItemSchema,
  deletedPhotoSchema,
  type PhotoEdit,
  crossListSchema,
  itemDetailSchema,
  itemsSchema,
  locationsSchema,
  lookupSchema,
  uploadedPhotoSchema,
} from './inventoryTypes';
import {
  saleEmailSchema,
} from './channelTypes';

export const inventoryApi = {
  listItems: (search?: string) =>
    apiRequest(
      `/api/items${search ? `?search=${encodeURIComponent(search)}` : ''}`, itemsSchema,
    ),
  getItem: (id: string) =>
    apiRequest(`/api/items/${encodeURIComponent(id)}`, itemDetailSchema),
  createItem: (body: Record<string, unknown>) =>
    apiRequest('/api/items', createdItemSchema, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateItem: (itemId: string, body: Record<string, unknown>) =>
    apiRequest(`/api/items/${encodeURIComponent(itemId)}`, createdItemSchema, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  uploadPhoto: (itemId: string, dataBase64: string, altTag?: string) =>
    apiRequest(`/api/items/${encodeURIComponent(itemId)}/photos`, uploadedPhotoSchema, {
      method: 'POST',
      body: JSON.stringify({ dataBase64, altTag }),
    }),
  editPhoto: (photoId: string, edit: PhotoEdit) =>
    apiRequest(`/api/photos/${encodeURIComponent(photoId)}/edit`, uploadedPhotoSchema, {
      method: 'POST',
      body: JSON.stringify(edit),
    }),
  deletePhoto: (photoId: string) =>
    apiRequest(`/api/photos/${encodeURIComponent(photoId)}`, deletedPhotoSchema, {
      method: 'DELETE',
    }),
  listLocations: () => apiRequest('/api/locations', locationsSchema),
  lookupCatalog: (params: { isbn?: string; discogsReleaseId?: string }) => {
    const q = params.isbn
      ? `isbn=${encodeURIComponent(params.isbn)}`
      : `discogsReleaseId=${encodeURIComponent(params.discogsReleaseId ?? '')}`;
    return apiRequest(
      `/api/catalog/lookup?${q}`, lookupSchema,
    );
  },
  crossListItem: (itemId: string, channels: string[]) =>
    apiRequest(
      `/api/items/${encodeURIComponent(itemId)}/cross-list`, crossListSchema,
      { method: 'POST', body: JSON.stringify({ channels }) },
    ),
  ingestSaleEmail: (body: { messageId: string; from: string; subject: string; text: string }) =>
    apiRequest('/api/listings/email-sale-ingest', saleEmailSchema, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getCsvExportUrl: (format: 'generic' | 'poshmark' | 'fb_commerce', status = 'all') =>
    `/api/listings/export.csv?format=${encodeURIComponent(format)}&status=${encodeURIComponent(status)}`,
};

export const getItemsQueryOptions = () =>
  queryOptions({ queryKey: ['items'], queryFn: () => inventoryApi.listItems() });

export const getItemQueryOptions = (id: string | undefined) =>
  queryOptions({
    queryKey: ['item', id],
    queryFn: () => inventoryApi.getItem(String(id)),
    enabled: Boolean(id),
  });

/** The key every item detail starts with, for a change that does not say which item it touched. */
export const getItemDetailsQueryKey = () => getItemQueryOptions(undefined).queryKey.slice(0, 1);
