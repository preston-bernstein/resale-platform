import {
  dashboardCountsRow,
  type OfferEventRow,
  type OfferThreadListRow,
  offerEventRow,
  offerThreadListRow,
  type ReservationListRow,
  reservationListRow,
} from './operatorOfferRows.js';

export type { OfferEventRow, OfferThreadListRow, ReservationListRow } from './operatorOfferRows.js';

import type { DbClient } from '#generic/db.js';
import { queryRow, queryRows } from '#product/dbRows.js';

const DEFAULT_LIMIT = 50;

export interface NegotiationDashboardCounts {
  openOffers: number;
  activeReservations: number;
  expiredReservations: number;
}

const OFFER_SELECT_SQL = `
  SELECT t.id, t.item_id, i.title AS item_title, t.channel_listing_id, t.channel,
         t.buyer_handle, t.binding_mode, t.status, t.current_turn, t.round_count,
         t.latest_buyer_offer_cents, t.latest_seller_counter_cents,
         t.expires_at::text AS expires_at, t.version,
         i.acquisition_cost_cents, i.listing_price_cents, i.floor_price_cents,
         i.auto_accept_price_cents, t.updated_at::text AS updated_at
  FROM negotiation.threads t
  JOIN inventory.items i ON i.id = t.item_id`;

export async function listOfferThreadRows(
  tx: DbClient,
  onlyActive = true,
  limit = DEFAULT_LIMIT,
): Promise<OfferThreadListRow[]> {
  return queryRows(
    tx,
    offerThreadListRow,
    `${OFFER_SELECT_SQL}
     WHERE ($1 = false OR t.status IN ('open','awaiting_review'))
     ORDER BY t.updated_at DESC
     LIMIT $2`,
    [onlyActive, limit],
  );
}

export async function findOfferThreadDetailRow(
  tx: DbClient,
  threadId: string,
): Promise<OfferThreadListRow | null> {
  return queryRow(tx, offerThreadListRow, `${OFFER_SELECT_SQL} WHERE t.id = $1`, [threadId]);
}

export async function listOfferEventsForThread(
  tx: DbClient,
  threadId: string,
): Promise<OfferEventRow[]> {
  return queryRows(
    tx,
    offerEventRow,
    `SELECT id::text AS id, event_type, actor, amount_cents,
            buyer_message AS message, policy_rationale AS rationale,
            created_at::text AS created_at
     FROM negotiation.offer_events
     WHERE thread_id = $1
     ORDER BY created_at ASC`,
    [threadId],
  );
}

export async function listReservationRows(
  tx: DbClient,
  onlyActive = true,
  limit = DEFAULT_LIMIT,
): Promise<ReservationListRow[]> {
  return queryRows(
    tx,
    reservationListRow,
    `SELECT r.id, r.item_id, i.title AS item_title, r.channel, r.kind, r.status,
            r.agreed_price_cents, r.buyer_label, r.expires_at::text AS expires_at,
            r.created_at::text AS created_at
     FROM negotiation.reservations r
     JOIN inventory.items i ON i.id = r.item_id
     WHERE ($1 = false OR r.status = 'active')
     ORDER BY r.expires_at ASC
     LIMIT $2`,
    [onlyActive, limit],
  );
}

export async function queryNegotiationDashboardCounts(
  tx: DbClient,
): Promise<NegotiationDashboardCounts> {
  const res = await queryRow(
    tx,
    dashboardCountsRow,
    `SELECT
       (SELECT count(*)::int FROM negotiation.threads WHERE status IN ('open','awaiting_review')) AS open_offers,
       (SELECT count(*)::int FROM negotiation.reservations WHERE status = 'active') AS active_res,
       (SELECT count(*)::int FROM negotiation.reservations WHERE status = 'active' AND expires_at <= now()) AS expired_res`,
  );
  const row = res;
  return {
    openOffers: row?.open_offers ?? 0,
    activeReservations: row?.active_res ?? 0,
    expiredReservations: row?.expired_res ?? 0,
  };
}
