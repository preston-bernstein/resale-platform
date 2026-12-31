import { type DbClient, requireFirstRow } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import { idRow, queryRow, queryRows } from '#product/dbRows.js';
import { minOfferRow } from './ruleRows.js';

export async function findPoshmarkMinOtlLast90Days(
  tx: DbClient,
  channelListingId: string,
): Promise<number | null> {
  const res = await queryRow(
    tx,
    minOfferRow,
    `SELECT MIN(offered_price_cents) AS min_offered
     FROM negotiation.outbound_offers
     WHERE channel_listing_id = $1
       AND channel = 'poshmark'
       AND status IN ('sent','accepted','expired')
       AND sent_at >= now() - interval '90 days'`,
    [channelListingId],
  );
  return res?.min_offered ?? null;
}

export async function hasActiveEbayWatcherOffer(
  tx: DbClient,
  channelListingId: string,
): Promise<boolean> {
  const res = await queryRows(
    tx,
    idRow,
    `SELECT id FROM negotiation.outbound_offers
     WHERE channel_listing_id = $1
       AND channel = 'ebay'
       AND status = 'sent'
       AND expires_at > now()
     LIMIT 1`,
    [channelListingId],
  );
  return res.length > 0;
}

export async function insertOutboundOfferRow(
  tx: DbClient,
  params: {
    channelListingId: string;
    channel: ChannelId;
    offeredPriceCents: number;
    shippingDiscountCents: number;
    discountBps: number;
    externalOfferId: string | null;
    status: 'suggested' | 'sent' | 'skipped_floor';
    expiresAtIso: string | null;
    sentAtIso: string | null;
  },
): Promise<string> {
  const res = await queryRows(
    tx,
    idRow,
    `INSERT INTO negotiation.outbound_offers (
       channel_listing_id, channel, offered_price_cents, shipping_discount_cents, discount_pct_bps,
       external_offer_id, status, expires_at, sent_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [
      params.channelListingId,
      params.channel,
      params.offeredPriceCents,
      params.shippingDiscountCents,
      params.discountBps,
      params.externalOfferId,
      params.status,
      params.expiresAtIso,
      params.sentAtIso,
    ],
  );
  return requireFirstRow(res, 'insertOutboundOfferRow').id;
}
