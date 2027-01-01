import { withTenantTx } from '#generic/db.js';
import {
  type AutomationRuntime,
  createRuntimeClient,
  profileFor,
  withProfileLock,
} from '../automation/automationRuntime.js';
import { sendInboxReply } from '../automation/facebookInboxPage.js';
import { withSidecarPage } from '../automation/sidecarPage.js';
import { AUTOMATION_RECIPES } from '../core/automationRecipes.js';
import { hasVerifiedSession } from '../core/automationSession.js';
import { ConnectorPlatformError } from '../core/errors.js';
import { openAutomationGate } from './automationGate.js';
import { recordCircuitFailure, recordCircuitSuccess } from './circuitBreaker.js';
import { FACEBOOK_CHANNEL } from './facebookInbox.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';
import { assertSlidingWindowCap, recordPacingEvent } from './pacing.js';

export interface SendReplyResult {
  sent: boolean;
  mode: 'live' | 'dry_run';
  reason: 'flag' | 'no_session' | null;
}

async function assertReplyPacing(
  runtime: AutomationRuntime,
  tenantId: string,
  connectionId: string,
): Promise<void> {
  const { windowHours, cap } = AUTOMATION_RECIPES[FACEBOOK_CHANNEL].pacing;
  await withTenantTx(
    runtime.pool,
    tenantId,
    (tx) =>
      assertSlidingWindowCap(tx, {
        channel: FACEBOOK_CHANNEL,
        connectionId,
        actionKind: 'tier2_action',
        windowHours,
        cap,
      }),
    APP_TX_OPTIONS,
  );
}

function settleReply(
  runtime: AutomationRuntime,
  tenantId: string,
  connectionId: string,
  failure?: unknown,
): Promise<void> {
  return withTenantTx(
    runtime.pool,
    tenantId,
    async (tx) => {
      if (failure !== undefined) {
        if (failure instanceof ConnectorPlatformError) {
          await recordCircuitFailure(tx, connectionId, failure.message);
        }
        return;
      }
      await recordCircuitSuccess(tx, connectionId);
      await recordPacingEvent(tx, connectionId, 'tier2_action');
    },
    APP_TX_OPTIONS,
  );
}

export async function sendFacebookReply(params: {
  runtime: AutomationRuntime;
  tenantId: string;
  threadUrl: string;
  text: string;
}): Promise<SendReplyResult> {
  const gate = await openAutomationGate(params.runtime, {
    tenantId: params.tenantId,
    channel: FACEBOOK_CHANNEL,
  });
  if (!hasVerifiedSession(gate.session)) {
    return { sent: false, mode: 'dry_run', reason: 'no_session' };
  }
  if (params.runtime.dryRun) return { sent: false, mode: 'dry_run', reason: 'flag' };
  await assertReplyPacing(params.runtime, params.tenantId, gate.connectionId);
  const client = createRuntimeClient(params.runtime, FACEBOOK_CHANNEL);
  const profile = profileFor(params.runtime, params.tenantId, FACEBOOK_CHANNEL);
  try {
    await withProfileLock(profile.namespace, () =>
      withSidecarPage(client, profile, (pageId) =>
        sendInboxReply(client, pageId, params.threadUrl, params.text),
      ),
    );
    await settleReply(params.runtime, params.tenantId, gate.connectionId);
    return { sent: true, mode: 'live', reason: null };
  } catch (failure) {
    await settleReply(params.runtime, params.tenantId, gate.connectionId, failure);
    throw failure;
  }
}
