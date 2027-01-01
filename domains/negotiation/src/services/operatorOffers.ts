import type { DbClient } from '#generic/db.js';
import { NotFoundError, unwrap } from '#generic/errors.js';
import { isNullish } from '#generic/nullish.js';
import { type AssistedDecisionCard, buildAssistedDecisionCard } from '../core/assistedCards.js';
import {
  findOfferThreadDetailRow,
  listOfferEventsForThread,
  listOfferThreadRows,
  listReservationRows,
  type NegotiationDashboardCounts,
  type OfferEventRow,
  type OfferThreadListRow,
  queryNegotiationDashboardCounts,
  type ReservationListRow,
} from '../repo/operatorOfferRepo.js';
import type { NegotiationPolicy } from '../types.js';

export { type RespondOfferInput, respondToOfferThread } from './offerRespond.js';
export type { NegotiationDashboardCounts, OfferEventRow, OfferThreadListRow, ReservationListRow };

const DEFAULT_MAX_COUNTER_ROUNDS = 3;
const DEFAULT_CARD_POLICY: NegotiationPolicy = {
  offersEnabled: true,
  autoAcceptEnabled: true,
  autoDeclineEnabled: true,
  autoCounterEnabled: true,
  proactiveOffersEnabled: false,
  counterStrategy: 'midpoint',
  maxCounterRounds: DEFAULT_MAX_COUNTER_ROUNDS,
  staleDaysFloorRelaxBps: 0,
};

export interface OfferThreadWithCard {
  thread: OfferThreadListRow;
  decisionCard: AssistedDecisionCard | null;
}

export async function listActiveOffers(
  tx: DbClient,
  onlyActive = true,
): Promise<OfferThreadWithCard[]> {
  const rows = await listOfferThreadRows(tx, onlyActive);
  return rows.map((thread) => ({ thread, decisionCard: computeDecisionCard(thread) }));
}

export async function getOfferThreadDetail(
  tx: DbClient,
  threadId: string,
): Promise<{
  thread: OfferThreadListRow;
  decisionCard: AssistedDecisionCard | null;
  events: OfferEventRow[];
}> {
  const thread = await findOfferThreadDetailRow(tx, threadId);
  if (!thread) throw new NotFoundError('OfferThread', threadId, 'THREAD_NOT_FOUND');
  const events = await listOfferEventsForThread(tx, threadId);
  return { thread, decisionCard: computeDecisionCard(thread), events };
}

export function listReservations(tx: DbClient, onlyActive = true): Promise<ReservationListRow[]> {
  return listReservationRows(tx, onlyActive);
}

export function getNegotiationDashboardCounts(tx: DbClient): Promise<NegotiationDashboardCounts> {
  return queryNegotiationDashboardCounts(tx);
}

function computeDecisionCard(row: OfferThreadListRow): AssistedDecisionCard | null {
  if (isNullish(row.latest_buyer_offer_cents) || isNullish(row.listing_price_cents)) return null;
  const floorCents = row.floor_price_cents ?? row.acquisition_cost_cents;
  return unwrap(
    buildAssistedDecisionCard({
      channel: row.channel,
      offerGrossCents: row.latest_buyer_offer_cents,
      acquisitionCostCents: row.acquisition_cost_cents,
      bounds: {
        askCents: row.listing_price_cents,
        floorCents,
        autoAcceptCents: row.auto_accept_price_cents ?? row.listing_price_cents,
      },
      policy: DEFAULT_CARD_POLICY,
    }),
  );
}
