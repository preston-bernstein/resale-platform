import { withTenantTx } from '#generic/db.js';
import { NotFoundError, unwrap } from '#generic/errors.js';
import { decryptEnvelope } from '#generic/security/crypto.js';
import type { AutomationRuntime } from '../automation/automationRuntime.js';
import { AUTOMATION_RECIPES } from '../core/automationRecipes.js';
import type { AutomatedChannel, AutomationOperation } from '../core/automationRecipeTypes.js';
import { type AutomationSession, decodeSession } from '../core/automationSession.js';
import { ConnectorGatingError, ConnectorPlatformError } from '../core/errors.js';
import { buildAadScope } from '../core/rateLimits.js';
import { oauthTokenSchema } from '../core/storedSecrets.js';
import { findCredentialEnvelopeRow } from '../repo/credentialRepo.js';
import { recordPacingEvent } from '../repo/pacingRepo.js';
import { findChannelConnectionRow } from '../repo/tier1AuthRepo.js';
import {
  assertConnectionAllowed,
  recordCircuitFailure,
  recordCircuitSuccess,
} from './circuitBreaker.js';
import { APP_TX_OPTIONS, toEnvelope } from './oauthRefresh.js';
import { assertPoshmarkRelistAllowed, assertSlidingWindowCap } from './pacing.js';

const AUTOMATION_ENVIRONMENT = 'production';

export interface OpenGate {
  connectionId: string;
  session: AutomationSession | null;
}

/**
 * The write gate for every automated run: an active connection set to `automated`, a live
 * consent record, a closed circuit. Returns the stored session, if there is one.
 */
export function openAutomationGate(
  runtime: AutomationRuntime,
  params: { tenantId: string; channel: AutomatedChannel },
): Promise<OpenGate> {
  return withTenantTx(
    runtime.pool,
    params.tenantId,
    async (tx) => {
      const conn = await findChannelConnectionRow(tx, params.channel, AUTOMATION_ENVIRONMENT);
      if (!conn)
        throw new NotFoundError('ChannelConnection', params.channel, 'CONNECTION_NOT_FOUND');
      const allowed = await assertConnectionAllowed(tx, conn.id);
      // WHY: assisted mode needs no consent, so the generic gate alone would let it through.
      if (allowed.executionMode !== 'automated') {
        throw new ConnectorGatingError('missing_consent', conn.id);
      }
      const row = await findCredentialEnvelopeRow(tx, conn.id);
      const session =
        row && runtime.keyRing
          ? decodeSession(
              decryptEnvelope(
                runtime.keyRing,
                unwrap(buildAadScope(params.tenantId, conn.id)),
                toEnvelope(row),
                oauthTokenSchema,
              ).accessToken,
            )
          : null;
      return { connectionId: conn.id, session };
    },
    APP_TX_OPTIONS,
  );
}

export interface PacingParams {
  tenantId: string;
  channel: AutomatedChannel;
  connectionId: string;
  operation: AutomationOperation;
  itemId?: string | undefined;
}

/** Live runs only: the per-channel action cap and Poshmark's relist cooldown. */
export function assertPacingAllowed(runtime: AutomationRuntime, p: PacingParams): Promise<void> {
  const { windowHours, cap } = AUTOMATION_RECIPES[p.channel].pacing;
  return withTenantTx(
    runtime.pool,
    p.tenantId,
    async (tx) => {
      await assertSlidingWindowCap(tx, {
        channel: p.channel,
        connectionId: p.connectionId,
        actionKind: 'tier2_action',
        windowHours,
        cap,
      });
      if (p.channel === 'poshmark' && p.operation === 'create' && p.itemId) {
        await assertPoshmarkRelistAllowed(tx, p.connectionId, p.itemId);
      }
    },
    APP_TX_OPTIONS,
  );
}

export interface SettleParams extends PacingParams {
  submittedOperations: readonly string[];
  failure?: unknown;
}

/**
 * Live runs only. Success closes the circuit and records pacing events for what was submitted;
 * a sidecar or marketplace failure counts against the breaker.
 */
export function settleLiveRun(runtime: AutomationRuntime, p: SettleParams): Promise<void> {
  return withTenantTx(
    runtime.pool,
    p.tenantId,
    async (tx) => {
      if (p.failure !== undefined) {
        if (p.failure instanceof ConnectorPlatformError) {
          await recordCircuitFailure(tx, p.connectionId, p.failure.message);
        }
        return;
      }
      await recordCircuitSuccess(tx, p.connectionId);
      for (const operation of p.submittedOperations) {
        await recordPacingEvent(tx, p.connectionId, 'tier2_action', p.itemId);
        if (p.channel === 'poshmark' && operation === 'delist') {
          await recordPacingEvent(tx, p.connectionId, 'poshmark_delist', p.itemId);
        }
      }
    },
    APP_TX_OPTIONS,
  );
}
