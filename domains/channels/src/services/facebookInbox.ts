import { type DbClient, withTenantTx } from '#generic/db.js';
import { defaultSleep } from '../automation/automationOperationRunner.js';
import {
  type AutomationRuntime,
  createRuntimeClient,
  profileFor,
  withProfileLock,
} from '../automation/automationRuntime.js';
import {
  actionableInboundMessages,
  type FacebookInboxMessage,
} from '../automation/facebookInbox.js';
import { readInboxMessages } from '../automation/facebookInboxPage.js';
import { withSidecarPage } from '../automation/sidecarPage.js';
import type { AutomatedChannel } from '../core/automationRecipeTypes.js';
import { hasVerifiedSession } from '../core/automationSession.js';
import {
  countRepliedThreadRows,
  insertInboxMessageRow,
  listPendingInboxRows,
  markInboxRow,
} from '../repo/inboxRepo.js';
import type { InboxMessageRow } from '../types.js';
import { openAutomationGate } from './automationGate.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';

export type { InboxMessageRow } from '../types.js';
export const FACEBOOK_CHANNEL: AutomatedChannel = 'fb_marketplace';

export interface FacebookInboxSyncResult {
  connectionId: string;
  mode: 'live' | 'dry_run';
  reason: 'flag' | 'no_session' | null;
  captured: number;
  fetched: number;
  inserted: number;
  pending: InboxMessageRow[];
}

async function storeInboxMessages(
  runtime: AutomationRuntime,
  tenantId: string,
  connectionId: string,
  messages: readonly FacebookInboxMessage[],
): Promise<{ inserted: number; pending: InboxMessageRow[] }> {
  return withTenantTx(
    runtime.pool,
    tenantId,
    async (tx) => {
      let inserted = 0;
      for (const message of actionableInboundMessages(messages)) {
        const row = await insertInboxMessageRow(tx, {
          connectionId,
          channel: FACEBOOK_CHANNEL,
          externalThreadId: message.externalThreadId,
          externalMessageId: message.externalMessageId,
          externalListingId: message.externalListingId,
          buyerHandle: message.buyerHandle,
          body: message.body,
          threadUrl: message.threadUrl,
        });
        if (row) inserted++;
      }
      const pending = await listPendingInboxRows(tx, FACEBOOK_CHANNEL);
      return { inserted, pending };
    },
    APP_TX_OPTIONS,
  );
}

function skippedSync(connectionId: string): FacebookInboxSyncResult {
  return {
    connectionId,
    mode: 'dry_run',
    reason: 'no_session',
    captured: 0,
    fetched: 0,
    inserted: 0,
    pending: [],
  };
}

export async function syncFacebookInbox(params: {
  runtime: AutomationRuntime;
  tenantId: string;
}): Promise<FacebookInboxSyncResult> {
  const gate = await openAutomationGate(params.runtime, {
    tenantId: params.tenantId,
    channel: FACEBOOK_CHANNEL,
  });
  if (!hasVerifiedSession(gate.session)) return skippedSync(gate.connectionId);
  const client = createRuntimeClient(params.runtime, FACEBOOK_CHANNEL);
  const profile = profileFor(params.runtime, params.tenantId, FACEBOOK_CHANNEL);
  const sleep = params.runtime.sleep ?? defaultSleep;
  const read = await withProfileLock(profile.namespace, () =>
    withSidecarPage(client, profile, (pageId) => readInboxMessages(client, pageId, sleep)),
  );
  const stored = await storeInboxMessages(
    params.runtime,
    params.tenantId,
    gate.connectionId,
    read.value.messages,
  );
  return {
    connectionId: gate.connectionId,
    mode: params.runtime.dryRun ? 'dry_run' : 'live',
    reason: params.runtime.dryRun ? 'flag' : null,
    captured: read.value.captured,
    fetched: read.value.messages.length,
    inserted: stored.inserted,
    pending: stored.pending,
  };
}

export function markInboxReplied(
  tx: DbClient,
  id: string,
  replyBody: string,
  policyAction: string,
): Promise<void> {
  return markInboxRow(tx, { id, status: 'replied', replyBody, policyAction });
}

export function markInboxNeedsReview(
  tx: DbClient,
  id: string,
  policyAction: string,
): Promise<void> {
  return markInboxRow(tx, { id, status: 'needs_review', policyAction });
}

export function countThreadReplies(tx: DbClient, externalThreadId: string): Promise<number> {
  return countRepliedThreadRows(tx, FACEBOOK_CHANNEL, externalThreadId);
}
