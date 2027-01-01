import {
  type AutomationRuntime,
  type InboxMessageRow,
  markInboxReplied,
  sendFacebookReply,
  syncFacebookInbox,
} from '#channels';
import { withTenantTx } from '#generic/db.js';
import { type LocalChatDecision, recordLocalChatOutcome } from '#negotiation';
import { DB_ROLES } from '#product/coreTypes.js';
import { markReview, planRow, type RowPlan } from './facebookInboxPlan.js';

const APP_TX_OPTIONS = { role: DB_ROLES.APP } as const;

export interface InboxSyncSummary {
  mode: 'live' | 'dry_run';
  reason: 'flag' | 'no_session' | null;
  fetched: number;
  inserted: number;
  replied: number;
  needsReview: number;
}

function needsHuman(decision: LocalChatDecision): boolean {
  return (
    decision.action === 'manual_review' ||
    decision.replyText === undefined ||
    decision.replyText.trim().length === 0
  );
}

async function recordReply(
  runtime: AutomationRuntime,
  tenantId: string,
  row: InboxMessageRow,
  plan: RowPlan,
): Promise<void> {
  await withTenantTx(
    runtime.pool,
    tenantId,
    async (tx) => {
      await recordLocalChatOutcome(tx, {
        itemId: plan.itemId,
        channel: 'fb_marketplace',
        channelListingId: plan.listingId,
        externalThreadId: row.external_thread_id,
        externalMessageId: row.external_message_id,
        buyerHandle: row.buyer_handle,
        message: row.body,
        decision: plan.decision,
      });
      await markInboxReplied(tx, row.id, plan.decision.replyText ?? '', plan.decision.action);
    },
    APP_TX_OPTIONS,
  );
}

async function processRow(
  runtime: AutomationRuntime,
  tenantId: string,
  row: InboxMessageRow,
): Promise<'replied' | 'needs_review' | 'deferred'> {
  const outcome = await planRow(runtime, tenantId, row);
  if (outcome.kind === 'skip') {
    await markReview(runtime, tenantId, row.id, outcome.reason);
    return 'needs_review';
  }
  if (needsHuman(outcome.plan.decision) || !row.thread_url) {
    await markReview(runtime, tenantId, row.id, outcome.plan.decision.action);
    return 'needs_review';
  }
  const sent = await sendFacebookReply({
    runtime,
    tenantId,
    threadUrl: row.thread_url,
    text: outcome.plan.decision.replyText ?? '',
  });
  if (!sent.sent) return 'deferred';
  try {
    await recordReply(runtime, tenantId, row, outcome.plan);
    return 'replied';
  } catch {
    await markReview(runtime, tenantId, row.id, 'record_failed');
    return 'needs_review';
  }
}

export async function runFacebookInboxSync(params: {
  runtime: AutomationRuntime;
  tenantId: string;
}): Promise<InboxSyncSummary> {
  const sync = await syncFacebookInbox(params);
  let replied = 0;
  let needsReview = 0;
  for (const row of sync.pending) {
    const result = await processRow(params.runtime, params.tenantId, row);
    if (result === 'replied') replied++;
    if (result === 'needs_review') needsReview++;
  }
  return {
    mode: sync.mode,
    reason: sync.reason,
    fetched: sync.fetched,
    inserted: sync.inserted,
    replied,
    needsReview,
  };
}
