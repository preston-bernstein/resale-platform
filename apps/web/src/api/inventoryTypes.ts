/** Inventory and catalog reply shapes. */
import { z } from 'zod';

const itemSchema = z.object({
  id: z.string(),
  internal_sku: z.string().nullable(),
  category: z.enum(['book', 'clothing', 'electronics', 'music_media', 'music_gear', 'general']),
  title: z.string(),
  description: z.string().nullable(),
  status: z.string(),
  location_id: z.string().nullable(),
  acquisition_cost_cents: z.number(),
  listing_price_cents: z.number().nullable(),
  floor_price_cents: z.number().nullable(),
  auto_accept_price_cents: z.number().nullable(),
  primary_photo_id: z.string().nullable().optional(),
  updated_at: z.string(),
});
export type InventoryItem = z.infer<typeof itemSchema>;

const photoSchema = z.object({
  id: z.string(),
  item_id: z.string(),
  mime_type: z.string(),
  size_bytes: z.number().nullable(),
  alt_tag: z.string().nullable(),
});
export type ItemPhoto = z.infer<typeof photoSchema>;

const locationSchema = z.object({ id: z.string(), code: z.string(), label: z.string() });
export type LocationEntry = z.infer<typeof locationSchema>;

export const itemsSchema = z.object({ items: z.array(itemSchema) });
export const itemDetailSchema = z.object({ item: itemSchema, photos: z.array(photoSchema) });
export type ItemDetail = z.infer<typeof itemDetailSchema>;
export const createdItemSchema = z.object({ item: itemSchema });
export const uploadedPhotoSchema = z.object({ photo: photoSchema });
export const deletedPhotoSchema = z.object({ deleted: z.boolean() });
export interface PhotoEdit {
  auto?: boolean;
  rotate?: number;
  crop?: { top: number; right: number; bottom: number; left: number };
}
export const locationsSchema = z.object({ locations: z.array(locationSchema) });
export const lookupSchema = z.object({
  kind: z.string(),
  result: z.record(z.string(), z.unknown()).nullable(),
});
export const crossListSchema = z.object({
  queuedApiJobs: z.number(),
  createdManualTasks: z.array(z.string()),
});
