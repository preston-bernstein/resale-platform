import { z } from 'zod';
import type { ChannelId, ExecutionMode } from '#product/coreTypes.js';
import {
  channelIdColumn,
  environmentColumn,
  executionModeColumn,
  jsonObjectColumn,
} from '#product/dbRows.js';

export const channelConnectionSummaryRow = z.object({
  id: z.string(),
  channel: channelIdColumn,
  environment: environmentColumn,
  execution_mode: executionModeColumn,
  status: z.enum(['active', 'paused', 'action_required', 'disconnected']),
  external_account_id: z.string().nullable(),
  circuit_state: z.enum(['closed', 'open', 'half_open']),
  consecutive_failures: z.number().int(),
  open_until: z.string().nullable(),
  last_error: z.string().nullable(),
  has_active_consent: z.boolean(),
  has_credentials: z.boolean(),
  updated_at: z.string(),
}) satisfies z.ZodType<ChannelConnectionSummaryRow>;

export interface ChannelConnectionSummaryRow {
  id: string;
  channel: ChannelId;
  environment: string;
  execution_mode: ExecutionMode;
  status: string;
  external_account_id: string | null;
  circuit_state: string;
  consecutive_failures: number;
  open_until: string | null;
  last_error: string | null;
  has_active_consent: boolean;
  has_credentials: boolean;
  updated_at: string;
}

export const queuedInboundWebhookRow = z.object({
  id: z.number().int(),
  tenant_id: z.string(),
  connection_id: z.string(),
  channel: channelIdColumn,
  external_event_id: z.string(),
  event_topic: z.string(),
  raw_payload: jsonObjectColumn,
}) satisfies z.ZodType<QueuedInboundWebhookRow>;

export interface QueuedInboundWebhookRow {
  id: number;
  tenant_id: string;
  connection_id: string;
  channel: ChannelId;
  external_event_id: string;
  event_topic: string;
  raw_payload: Record<string, unknown>;
}

export const degradedRow = z.object({ degraded: z.number().int() });
