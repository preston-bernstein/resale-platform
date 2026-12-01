import { isFuture } from 'date-fns';
import type { DbClient } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import { scrubSecrets } from '#product/scrub.js';
import { ConnectorGatingError } from '../core/errors.js';
import {
  findConnectionForGating,
  hasActiveAutomationConsent,
  lockConnectionHealth,
  markCircuitHalfOpen,
  upsertCircuitFailure,
  upsertCircuitSuccess,
} from '../repo/healthRepo.js';

export const CIRCUIT_FAILURE_THRESHOLD = 5;

/**
 * Verifies connection status, explicit automation consent (when `execution_mode = 'automated'`),
 * and circuit breaker state before any outbound marketplace write.
 */
export async function assertConnectionAllowed(
  tx: DbClient,
  connectionId: string,
): Promise<{
  channel: ChannelId;
  executionMode: 'api' | 'assisted' | 'automated';
  environment: string;
}> {
  const row = await findConnectionForGating(tx, connectionId);
  if (row?.status !== 'active') {
    throw new ConnectorGatingError('connection_not_active', connectionId);
  }
  if (row.execution_mode === 'automated' && !(await hasActiveAutomationConsent(tx, connectionId))) {
    throw new ConnectorGatingError('missing_consent', connectionId);
  }

  const health = await lockConnectionHealth(tx, connectionId);
  if (health?.circuit_state === 'open') {
    if (!health.open_until || isFuture(new Date(health.open_until))) {
      throw new ConnectorGatingError('circuit_open', connectionId);
    }
    await markCircuitHalfOpen(tx, connectionId);
  }

  return {
    channel: row.channel,
    executionMode: row.execution_mode,
    environment: row.environment,
  };
}

export function recordCircuitSuccess(tx: DbClient, connectionId: string): Promise<void> {
  return upsertCircuitSuccess(tx, connectionId);
}

/**
 * Increments consecutive upstream 5xx/network failures; opens circuit at 5 failures
 * with exponential cool-off (1m → 5m → 15m).
 */
export function recordCircuitFailure(
  tx: DbClient,
  connectionId: string,
  rawError: string,
): Promise<{ circuitState: 'closed' | 'open'; consecutiveFailures: number }> {
  return upsertCircuitFailure(tx, connectionId, scrubSecrets(rawError), CIRCUIT_FAILURE_THRESHOLD);
}
