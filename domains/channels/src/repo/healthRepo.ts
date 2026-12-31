import { z } from 'zod';
import { type DbClient, requireFirstRow } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import {
  channelIdColumn,
  environmentColumn,
  executionModeColumn,
  idRow,
  queryRow,
  queryRows,
  timestamptzColumn,
} from '#product/dbRows.js';

const connectionGatingRow = z.object({
  channel: channelIdColumn,
  execution_mode: executionModeColumn,
  environment: environmentColumn,
  status: z.enum(['active', 'paused', 'action_required', 'disconnected']),
}) satisfies z.ZodType<ConnectionGatingRow>;
export interface ConnectionGatingRow {
  channel: ChannelId;
  execution_mode: 'api' | 'assisted' | 'automated';
  environment: string;
  status: string;
}

const circuitState = z.enum(['closed', 'open', 'half_open']);
const lockedHealthRow = z.object({
  circuit_state: circuitState,
  open_until: timestamptzColumn.nullable(),
});
const failedCircuitRow = z.object({
  circuit_state: circuitState.exclude(['half_open']),
  consecutive_failures: z.number().int(),
});

export async function findConnectionForGating(
  tx: DbClient,
  connectionId: string,
): Promise<ConnectionGatingRow | null> {
  return queryRow(
    tx,
    connectionGatingRow,
    `SELECT channel, execution_mode, environment, status
     FROM channels.connections
     WHERE id = $1`,
    [connectionId],
  );
}

export async function hasActiveAutomationConsent(
  tx: DbClient,
  connectionId: string,
): Promise<boolean> {
  const res = await queryRows(
    tx,
    idRow,
    `SELECT id FROM channels.automation_consents
     WHERE connection_id = $1 AND revoked_at IS NULL
     LIMIT 1`,
    [connectionId],
  );
  return res.length > 0;
}

export async function lockConnectionHealth(
  tx: DbClient,
  connectionId: string,
): Promise<z.infer<typeof lockedHealthRow> | null> {
  return queryRow(
    tx,
    lockedHealthRow,
    `SELECT circuit_state, open_until FROM channels.connection_health
     WHERE connection_id = $1 FOR UPDATE`,
    [connectionId],
  );
}

export async function markCircuitHalfOpen(tx: DbClient, connectionId: string): Promise<void> {
  await tx.query(
    `UPDATE channels.connection_health SET circuit_state = 'half_open', updated_at = now()
     WHERE connection_id = $1`,
    [connectionId],
  );
}

export async function upsertCircuitSuccess(tx: DbClient, connectionId: string): Promise<void> {
  await tx.query(
    `INSERT INTO channels.connection_health (connection_id, circuit_state, consecutive_failures, open_until, last_error)
     VALUES ($1, 'closed', 0, NULL, NULL)
     ON CONFLICT (connection_id) DO UPDATE SET
       circuit_state = 'closed',
       consecutive_failures = 0,
       open_until = NULL,
       last_error = NULL,
       updated_at = now()`,
    [connectionId],
  );
}

const UPSERT_CIRCUIT_FAILURE_SQL = `
  INSERT INTO channels.connection_health (connection_id, circuit_state, consecutive_failures, last_error)
  VALUES ($1, 'closed', 1, $2)
  ON CONFLICT (connection_id) DO UPDATE SET
    consecutive_failures = channels.connection_health.consecutive_failures + 1,
    circuit_state = CASE
      WHEN channels.connection_health.consecutive_failures + 1 >= $3 THEN 'open'
      ELSE 'closed'
    END,
    open_until = CASE
      WHEN channels.connection_health.consecutive_failures + 1 >= $3
        THEN now() + (
          CASE
            WHEN channels.connection_health.consecutive_failures + 1 >= 10 THEN interval '15 minutes'
            WHEN channels.connection_health.consecutive_failures + 1 >= 7  THEN interval '5 minutes'
            ELSE interval '1 minute'
          END
        )
      ELSE NULL
    END,
    last_error = $2,
    updated_at = now()
  RETURNING circuit_state, consecutive_failures`;

export async function upsertCircuitFailure(
  tx: DbClient,
  connectionId: string,
  scrubbedError: string,
  failureThreshold: number,
): Promise<{ circuitState: 'closed' | 'open'; consecutiveFailures: number }> {
  const res = await queryRows(tx, failedCircuitRow, UPSERT_CIRCUIT_FAILURE_SQL, [
    connectionId,
    scrubbedError,
    failureThreshold,
  ]);
  const updated = requireFirstRow(res, 'upsertCircuitFailure');
  return {
    circuitState: updated.circuit_state,
    consecutiveFailures: updated.consecutive_failures,
  };
}
