import { z } from 'zod';

const MAX_TITLE_LEN = 200;
const MAX_DESC_LEN = 4000;
const MAX_SKU_LEN = 64;
const MAX_SEARCH_LEN = 120;
const MAX_ALT_LEN = 200;
const MAX_LIST_LIMIT = 100;
const BYTES_PER_KIB = 1024;
const BYTES_PER_MIB = BYTES_PER_KIB * BYTES_PER_KIB;
const MAX_BASE64_MIB = 12;
const PHOTO_BODY_LIMIT_MIB = 13;
const MAX_BASE64_PHOTO_LEN = MAX_BASE64_MIB * BYTES_PER_MIB;

export const PHOTO_UPLOAD_BODY_LIMIT_BYTES = PHOTO_BODY_LIMIT_MIB * BYTES_PER_MIB;

const itemCategorySchema = z.enum([
  'book',
  'clothing',
  'electronics',
  'music_media',
  'music_gear',
  'general',
]);
const itemStatusSchema = z.enum([
  'Unlisted',
  'Listed',
  'Sale Pending',
  'Sold',
  'Removed',
  'Donated',
  'Discarded',
]);

export const LIST_ITEMS_SCHEMA = {
  operationId: 'listInventoryItems',
  tags: ['Inventory'],
  description: 'Lists tenant inventory items with optional status, category, and search filters.',
  querystring: z.object({
    status: itemStatusSchema.optional(),
    category: itemCategorySchema.optional(),
    search: z.string().max(MAX_SEARCH_LEN).optional(),
    limit: z.coerce.number().int().min(1).max(MAX_LIST_LIMIT).optional(),
  }),
};

const ITEM_ID_PARAMS_SCHEMA = z.object({ id: z.string().uuid() });
const PHOTO_ID_PARAMS_SCHEMA = z.object({ photoId: z.string().uuid() });

export const GET_ITEM_SCHEMA = {
  operationId: 'getInventoryItem',
  tags: ['Inventory'],
  description: 'Returns item details and EXIF-stripped photo metadata.',
  params: ITEM_ID_PARAMS_SCHEMA,
};

export const CREATE_ITEM_SCHEMA = {
  operationId: 'createInventoryItem',
  tags: ['Inventory'],
  description: 'Creates a new inventory item from mobile intake or the operator PWA.',
  body: z.object({
    title: z.string().trim().min(1).max(MAX_TITLE_LEN),
    category: itemCategorySchema,
    description: z.string().max(MAX_DESC_LEN).nullable().optional(),
    internalSku: z.string().trim().min(1).max(MAX_SKU_LEN).nullable().optional(),
    locationId: z.string().uuid().nullable().optional(),
    acquisitionCostCents: z.number().int().nonnegative().optional(),
    listingPriceCents: z.number().int().nonnegative().nullable().optional(),
    floorPriceCents: z.number().int().nonnegative().nullable().optional(),
    autoAcceptPriceCents: z.number().int().nonnegative().nullable().optional(),
    status: itemStatusSchema.optional(),
  }),
};

export const UPDATE_ITEM_SCHEMA = {
  operationId: 'updateInventoryItem',
  tags: ['Inventory'],
  description: 'Updates editable item fields (price, floor, status, location, description).',
  params: ITEM_ID_PARAMS_SCHEMA,
  body: z.object({
    title: z.string().trim().min(1).max(MAX_TITLE_LEN).optional(),
    description: z.string().max(MAX_DESC_LEN).nullable().optional(),
    status: itemStatusSchema.optional(),
    locationId: z.string().uuid().nullable().optional(),
    listingPriceCents: z.number().int().nonnegative().nullable().optional(),
    floorPriceCents: z.number().int().nonnegative().nullable().optional(),
    autoAcceptPriceCents: z.number().int().nonnegative().nullable().optional(),
  }),
};

export const UPLOAD_PHOTO_SCHEMA = {
  operationId: 'uploadItemPhoto',
  tags: ['Inventory'],
  description: 'Uploads a photo as base64, strips EXIF/GPS server-side via Sharp, and stores it.',
  params: ITEM_ID_PARAMS_SCHEMA,
  body: z.object({
    dataBase64: z.string().min(1).max(MAX_BASE64_PHOTO_LEN),
    altTag: z.string().max(MAX_ALT_LEN).nullable().optional(),
  }),
};

export const GET_MEDIA_SCHEMA = {
  operationId: 'getItemPhotoMedia',
  tags: ['Inventory'],
  description: 'Streams an EXIF-stripped photo verified under tenant FORCE RLS.',
  params: PHOTO_ID_PARAMS_SCHEMA,
};

export const LIST_LOCATIONS_SCHEMA = {
  operationId: 'listInventoryLocations',
  tags: ['Inventory'],
  description: 'Lists physical storage bins and locations for mobile intake selection.',
};

export const CATALOG_LOOKUP_SCHEMA = {
  operationId: 'lookupCatalogCode',
  tags: ['Inventory'],
  description: 'Looks up ISBN book metadata or Discogs release metadata for fast mobile intake.',
  querystring: z.object({
    isbn: z.string().trim().min(1).optional(),
    discogsReleaseId: z.coerce.number().int().positive().optional(),
  }),
};
