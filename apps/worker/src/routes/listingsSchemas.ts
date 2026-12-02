import { z } from 'zod';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';

const MAX_ORDER_REF_LEN = 128;
const MAX_NOTE_LEN = 500;
const MAX_EMAIL_TEXT_LEN = 16_000;
const MAX_CHANNELS_PER_CROSS_LIST = 15;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const channelIdSchema = z
  .string()
  .refine((c): c is ChannelId => Object.hasOwn(CHANNEL_CATALOG, c), 'Unknown channel');

export const LIST_TASKS_SCHEMA = {
  operationId: 'listManualTasks',
  tags: ['Listings'],
  description: 'Lists Tier-2 assisted manual tasks (Copy Kits and urgent delist prompts).',
  querystring: z.object({
    status: z.enum(['open', 'completed', 'all']).default('open'),
  }),
};

export const GET_TASK_SCHEMA = {
  operationId: 'getManualTask',
  tags: ['Listings'],
  description: 'Returns a single manual task with its full Tier-2 Copy Kit payload.',
  params: z.object({ taskId: z.string().uuid() }),
};

export const COMPLETE_TASK_SCHEMA = {
  operationId: 'completeManualTask',
  tags: ['Listings'],
  description:
    'Marks a Tier-2 manual task completed (with optional live URL) and reconciles atomically.',
  params: z.object({ taskId: z.string().uuid() }),
  body: z
    .object({
      submittedExternalUrl: z.string().url().nullable().optional(),
    })
    .optional(),
};

export const CROSS_LIST_SCHEMA = {
  operationId: 'crossListItem',
  tags: ['Listings'],
  description: 'Cross-lists an item to Tier-1 API sync queues and Tier-2 Copy Kit manual tasks.',
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    channels: z.array(channelIdSchema).min(1).max(MAX_CHANNELS_PER_CROSS_LIST),
  }),
};

export const MARK_SOLD_SCHEMA = {
  operationId: 'markItemSold',
  tags: ['Listings'],
  description:
    'Atomically records a sale and fans out cross-channel API delists and urgent ntfy delist cards.',
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    winningChannel: channelIdSchema,
    salePriceCents: z.number().int().nonnegative(),
    saleDate: z.string().regex(ISO_DATE_RE, 'Expected YYYY-MM-DD'),
    externalOrderRef: z.string().trim().min(1).max(MAX_ORDER_REF_LEN),
  }),
};

export const LIST_CONFLICTS_SCHEMA = {
  operationId: 'listSaleConflicts',
  tags: ['Listings'],
  description: 'Lists double-sale conflicts awaiting operator resolution.',
  querystring: z.object({
    onlyOpen: z.coerce.boolean().default(true),
  }),
};

export const RESOLVE_CONFLICT_SCHEMA = {
  operationId: 'resolveSaleConflict',
  tags: ['Listings'],
  description: 'Marks a double-sale conflict resolved with an audit resolution note.',
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    resolutionNote: z.string().trim().min(1).max(MAX_NOTE_LEN),
  }),
};

export const EXPORT_CSV_SCHEMA = {
  operationId: 'exportListingsCsv',
  tags: ['Listings'],
  description:
    'Exports tenant inventory as a sanitized CSV pack (generic, Poshmark Bulk Upload, or Facebook Commerce).',
  querystring: z.object({
    format: z.enum(['generic', 'poshmark', 'fb_commerce']).default('generic'),
    status: z
      .enum(['Unlisted', 'Listed', 'Sale Pending', 'Sold', 'Removed', 'Donated', 'all'])
      .default('all'),
  }),
};

export const EMAIL_SALE_INGEST_SCHEMA = {
  operationId: 'ingestSaleNotificationEmail',
  tags: ['Listings'],
  description:
    'Parses a user-owned marketplace sale notification email and triggers 1-of-1 sale fan-out on an unambiguous match.',
  body: z.object({
    messageId: z.string().trim().min(1).max(MAX_NOTE_LEN),
    from: z.string().trim().min(1).max(MAX_NOTE_LEN),
    subject: z.string().trim().min(1).max(MAX_NOTE_LEN),
    text: z.string().max(MAX_EMAIL_TEXT_LEN),
    receivedAt: z.string().trim().min(1).optional(),
  }),
};
