import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import { queryRows, timestamptzColumn } from '#product/dbRows.js';

const accountEventRow = z.object({
  id: z.coerce.number().int(),
  channel: z.string(),
  flow_id: z.string().nullable(),
  action: z.string(),
  state: z.enum(['running', 'needs_user', 'succeeded', 'failed']),
  code: z.string().nullable(),
  message: z.string().nullable(),
  created_at: timestamptzColumn,
});

export type AccountEventRow = z.infer<typeof accountEventRow>;

export interface NewAccountEvent {
  channel: string;
  flowId?: string | undefined;
  action: string;
  state: AccountEventRow['state'];
  code?: string | undefined;
  message?: string | undefined;
}

export async function insertAccountEventRow(tx: DbClient, event: NewAccountEvent): Promise<void> {
  await tx.query(
    `INSERT INTO channels.account_events (channel, flow_id, account_action, state, code, message)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      event.channel,
      event.flowId ?? null,
      event.action,
      event.state,
      event.code ?? null,
      event.message ?? null,
    ],
  );
}

export function listAccountEventRows(tx: DbClient, limit: number): Promise<AccountEventRow[]> {
  return queryRows(
    tx,
    accountEventRow,
    `SELECT id, channel, flow_id, account_action AS action, state, code, message, created_at
     FROM channels.account_events
     ORDER BY id DESC
     LIMIT $1`,
    [limit],
  );
}
