import { z } from 'zod';
import type { ChannelId } from '#product/coreTypes.js';
import {
  bindingModeColumn,
  channelIdColumn,
  itemPriceColumns,
  reservationKindColumn,
} from '#product/dbRows.js';
import type { BindingMode } from '../types.js';

export const offerThreadListRow = z.object({
  id: z.string(),
  item_id: z.string(),
  item_title: z.string(),
  channel_listing_id: z.string(),
  channel: channelIdColumn,
  buyer_handle: z.string(),
  binding_mode: bindingModeColumn,
  status: z.enum([
    'open',
    'awaiting_review',
    'accepted',
    'declined',
    'expired',
    'superseded_by_sale',
  ]),
  current_turn: z.enum(['seller', 'buyer', 'terminal']),
  round_count: z.number().int(),
  latest_buyer_offer_cents: z.number().int().nullable(),
  latest_seller_counter_cents: z.number().int().nullable(),
  expires_at: z.string().nullable(),
  version: z.number().int(),
  ...itemPriceColumns,
  auto_accept_price_cents: z.number().int().nullable(),
  updated_at: z.string(),
}) satisfies z.ZodType<OfferThreadListRow>;
export interface OfferThreadListRow {
  id: string;
  item_id: string;
  item_title: string;
  channel_listing_id: string;
  channel: ChannelId;
  buyer_handle: string;
  binding_mode: BindingMode;
  status: string;
  current_turn: string;
  round_count: number;
  latest_buyer_offer_cents: number | null;
  latest_seller_counter_cents: number | null;
  expires_at: string | null;
  version: number;
  acquisition_cost_cents: number;
  listing_price_cents: number | null;
  floor_price_cents: number | null;
  auto_accept_price_cents: number | null;
  updated_at: string;
}

export const offerEventRow = z.object({
  id: z.string(),
  event_type: z.string(),
  actor: z.string(),
  amount_cents: z.number().int().nullable(),
  message: z.string().nullable(),
  rationale: z.string().nullable(),
  created_at: z.string(),
}) satisfies z.ZodType<OfferEventRow>;
export interface OfferEventRow {
  id: string;
  event_type: string;
  actor: string;
  amount_cents: number | null;
  message: string | null;
  rationale: string | null;
  created_at: string;
}

export const reservationListRow = z.object({
  id: z.string(),
  item_id: z.string(),
  item_title: z.string(),
  channel: channelIdColumn,
  kind: reservationKindColumn,
  status: z.enum(['active', 'converted_sold', 'released', 'expired']),
  agreed_price_cents: z.number().int().nullable(),
  buyer_label: z.string().nullable(),
  expires_at: z.string(),
  created_at: z.string(),
}) satisfies z.ZodType<ReservationListRow>;
export interface ReservationListRow {
  id: string;
  item_id: string;
  item_title: string;
  channel: ChannelId;
  kind: string;
  status: string;
  agreed_price_cents: number | null;
  buyer_label: string | null;
  expires_at: string;
  created_at: string;
}

export const dashboardCountsRow = z.object({
  open_offers: z.number().int(),
  active_res: z.number().int(),
  expired_res: z.number().int(),
});
