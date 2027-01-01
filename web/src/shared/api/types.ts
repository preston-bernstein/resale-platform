/** Server shapes. Every reply is parsed with these, and the types come from them. */
import { z } from 'zod';

export const dashboardSchema = z.object({
  openManualTasks: z.number(),
  urgentDelistTasks: z.number(),
  openConflicts: z.number(),
  pendingSyncJobs: z.number(),
  openOffers: z.number(),
  activeReservations: z.number(),
  expiredReservations: z.number(),
  degradedChannels: z.number(),
});
export type DashboardCounts = z.infer<typeof dashboardSchema>;

const manualTaskSchema = z.object({
  id: z.string(),
  item_id: z.string(),
  item_title: z.string(),
  channel: z.string(),
  external_url: z.string().nullable(),
  task_type: z.string(),
  urgency: z.enum(['urgent', 'normal', 'low']),
  status: z.string(),
  payload_snapshot: z.record(z.string(), z.unknown()),
  submitted_external_url: z.string().nullable(),
  created_at: z.string(),
});
export type ManualTask = z.infer<typeof manualTaskSchema>;

const decisionCardSchema = z.object({
  channel: z.string(),
  bindingMode: z.string(),
  nonBindingWarning: z.boolean(),
  offerGrossCents: z.number(),
  channelFeeCents: z.number(),
  estimatedNetCents: z.number(),
  estimatedProfitCents: z.number(),
  recommendedAction: z.enum(['ACCEPT', 'COUNTER', 'DECLINE', 'REVIEW']),
  suggestedCounterCents: z.number().optional(),
  rationale: z.string(),
  cannedLocalReply: z.string().optional(),
});
/** @public */
export type AssistedDecisionCard = z.infer<typeof decisionCardSchema>;

const offerSchema = z.object({
  thread: z.object({
    id: z.string(),
    item_id: z.string(),
    item_title: z.string(),
    channel: z.string(),
    buyer_handle: z.string(),
    status: z.string(),
    latest_buyer_offer_cents: z.number().nullable(),
    latest_seller_counter_cents: z.number().nullable(),
    version: z.number(),
  }),
  decisionCard: decisionCardSchema.nullable(),
});
export type OfferWithCard = z.infer<typeof offerSchema>;

export const tasksSchema = z.object({ tasks: z.array(manualTaskSchema) });
export const offersSchema = z.object({ offers: z.array(offerSchema) });
export const notificationSchema = z.object({ sent: z.boolean(), topic: z.string() });


const conflictSchema = z.object({
  id: z.string(),
  item_id: z.string(),
  item_title: z.string(),
  winning_channel: z.string(),
  conflicting_channel: z.string(),
  conflicting_order_ref: z.string().nullable(),
  resolved_at: z.string().nullable(),
  created_at: z.string(),
});
export type SaleConflict = z.infer<typeof conflictSchema>;

const reservationSchema = z.object({
  id: z.string(),
  item_id: z.string(),
  item_title: z.string(),
  channel: z.string(),
  kind: z.string(),
  status: z.string(),
  agreed_price_cents: z.number(),
  buyer_label: z.string().nullable(),
  expires_at: z.string(),
});
export type ReservationEntry = z.infer<typeof reservationSchema>;

export const conflictsSchema = z.object({ conflicts: z.array(conflictSchema) });
export const reservationsSchema = z.object({ reservations: z.array(reservationSchema) });
export const completedSchema = z.object({ reconciled: z.boolean() });
export const resolvedSchema = z.object({ resolved: z.boolean() });
export const releasedSchema = z.object({ released: z.boolean() });


export const respondSchema = z.object({
  threadId: z.string(),
  decision: z.string(),
  reservationId: z.string().optional(),
});
