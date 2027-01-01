import {
  type AutomationRuntime,
  countThreadReplies,
  type InboxMessageRow,
  markInboxNeedsReview,
} from '#channels';
import { withTenantTx } from '#generic/db.js';
import { findChannelListingByExternalId } from '#listings';
import { evaluateLocalChatForItem, type LocalChatDecision } from '#negotiation';
import { DB_ROLES } from '#product/coreTypes.js';

const APP_TX_OPTIONS = { role: DB_ROLES.APP } as const;

export interface RowPlan {
  listingId: string;
  itemId: string;
  decision: LocalChatDecision;
}

export type PlanOutcome = { kind: 'skip'; reason: string } | { kind: 'plan'; plan: RowPlan };

export async function planRow(
  runtime: AutomationRuntime,
  tenantId: string,
  row: InboxMessageRow,
): Promise<PlanOutcome> {
  const externalListingId = row.external_listing_id;
  if (!externalListingId) return { kind: 'skip', reason: 'missing_listing_id' };
  return withTenantTx(
    runtime.pool,
    tenantId,
    async (tx) => {
      const listing = await findChannelListingByExternalId(tx, 'fb_marketplace', externalListingId);
      if (!listing) return { kind: 'skip', reason: 'unmatched_listing' };
      const roundCount = (await countThreadReplies(tx, row.external_thread_id)) + 1;
      const evaluation = await evaluateLocalChatForItem(tx, {
        itemId: listing.itemId,
        message: row.body,
        roundCount,
      });
      if (evaluation.item.status !== 'Listed') {
        return { kind: 'skip', reason: `item_${evaluation.item.status.toLowerCase()}` };
      }
      return {
        kind: 'plan',
        plan: { listingId: listing.id, itemId: listing.itemId, decision: evaluation.decision },
      };
    },
    APP_TX_OPTIONS,
  );
}

export async function markReview(
  runtime: AutomationRuntime,
  tenantId: string,
  rowId: string,
  action: string,
): Promise<void> {
  await withTenantTx(
    runtime.pool,
    tenantId,
    (tx) => markInboxNeedsReview(tx, rowId, action),
    APP_TX_OPTIONS,
  );
}
