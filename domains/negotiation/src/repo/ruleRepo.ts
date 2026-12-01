import { type DbClient, requireFirstRow } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { AppliedRulesSnapshot, DesiredNativeRules } from '../core/nativeRules.js';

export async function findAppliedNativeRules(
  tx: DbClient,
  channelListingId: string,
): Promise<AppliedRulesSnapshot | null> {
  const res = await tx.query<{ applied_rules_json: AppliedRulesSnapshot | null }>(
    `SELECT applied_rules_json FROM negotiation.native_rule_sync WHERE channel_listing_id = $1`,
    [channelListingId],
  );
  return res.rows[0]?.applied_rules_json ?? null;
}

export async function upsertNativeRuleSyncRow(
  tx: DbClient,
  channelListingId: string,
  desired: DesiredNativeRules,
  syncStatus: string,
): Promise<void> {
  await tx.query(
    `INSERT INTO negotiation.native_rule_sync (
       channel_listing_id, desired_offers_enabled, desired_auto_accept_cents,
       desired_auto_decline_cents, desired_max_discount_pct, sync_status
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (channel_listing_id) DO UPDATE SET
       desired_offers_enabled = excluded.desired_offers_enabled,
       desired_auto_accept_cents = excluded.desired_auto_accept_cents,
       desired_auto_decline_cents = excluded.desired_auto_decline_cents,
       desired_max_discount_pct = excluded.desired_max_discount_pct,
       sync_status = excluded.sync_status,
       updated_at = now()`,
    [
      channelListingId,
      desired.offersEnabled,
      desired.autoAcceptCents,
      desired.autoDeclineCents,
      desired.maxDiscountPct,
      syncStatus,
    ],
  );
}

export async function markNativeRulesAppliedRow(
  tx: DbClient,
  channelListingId: string,
  snap: {
    offersEnabled: boolean;
    autoAcceptCents: number | null;
    autoDeclineCents: number | null;
    maxDiscountPct: number | null;
  },
): Promise<void> {
  await tx.query(
    `UPDATE negotiation.native_rule_sync
     SET applied_rules_json = $2,
         sync_status = CASE
           WHEN desired_offers_enabled = $3
            AND desired_auto_accept_cents IS NOT DISTINCT FROM $4
            AND desired_auto_decline_cents IS NOT DISTINCT FROM $5
            AND desired_max_discount_pct IS NOT DISTINCT FROM $6
           THEN 'in_sync'
           ELSE 'pending_push'
         END,
         last_pushed_at = now(),
         last_error = NULL,
         updated_at = now()
     WHERE channel_listing_id = $1`,
    [
      channelListingId,
      JSON.stringify(snap),
      snap.offersEnabled,
      snap.autoAcceptCents,
      snap.autoDeclineCents,
      snap.maxDiscountPct,
    ],
  );
}

export async function findPoshmarkMinOtlLast90Days(
  tx: DbClient,
  channelListingId: string,
): Promise<number | null> {
  const res = await tx.query<{ min_offered: number | null }>(
    `SELECT MIN(offered_price_cents) AS min_offered
     FROM negotiation.outbound_offers
     WHERE channel_listing_id = $1
       AND channel = 'poshmark'
       AND status IN ('sent','accepted','expired')
       AND sent_at >= now() - interval '90 days'`,
    [channelListingId],
  );
  return res.rows[0]?.min_offered ?? null;
}

export async function hasActiveEbayWatcherOffer(
  tx: DbClient,
  channelListingId: string,
): Promise<boolean> {
  const res = await tx.query<{ id: string }>(
    `SELECT id FROM negotiation.outbound_offers
     WHERE channel_listing_id = $1
       AND channel = 'ebay'
       AND status = 'sent'
       AND expires_at > now()
     LIMIT 1`,
    [channelListingId],
  );
  return res.rows.length > 0;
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
  const res = await tx.query<{ id: string }>(
    `INSERT INTO negotiation.outbound_offers (
       channel_listing_id, channel, offered_price_cents, shipping_discount_cents,
       discount_pct_bps, external_offer_id, status, expires_at, sent_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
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
  return requireFirstRow(res.rows, 'insertOutboundOfferRow').id;
}
