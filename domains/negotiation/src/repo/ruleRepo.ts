export {
  findPoshmarkMinOtlLast90Days,
  hasActiveEbayWatcherOffer,
  insertOutboundOfferRow,
} from './outboundOfferRepo.js';

import { type DbClient } from '#generic/db.js';
import { queryRow } from '#product/dbRows.js';
import type { AppliedRulesSnapshot, DesiredNativeRules } from '../core/nativeRules.js';
import { appliedRulesRow } from './ruleRows.js';

export async function findAppliedNativeRules(
  tx: DbClient,
  channelListingId: string,
): Promise<AppliedRulesSnapshot | null> {
  const res = await queryRow(
    tx,
    appliedRulesRow,
    `SELECT applied_rules_json FROM negotiation.native_rule_sync WHERE channel_listing_id = $1`,
    [channelListingId],
  );
  return res?.applied_rules_json ?? null;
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
