import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import { jsonObjectColumn, queryRows } from '#product/dbRows.js';

const outboxEventRow = z.object({
  id: z.number().int(),
  tenant_id: z.string(),
  aggregate_id: z.string(),
  event_type: z.string(),
  payload: jsonObjectColumn,
}) satisfies z.ZodType<OutboxEventRow>;
export interface OutboxEventRow {
  id: number;
  tenant_id: string;
  aggregate_id: string;
  event_type: string;
  payload: Record<string, unknown>;
}

export async function readOutboxEventsAfterCursor(
  tx: DbClient,
  consumerName: string,
  limit: number,
): Promise<OutboxEventRow[]> {
  return queryRows(
    tx,
    outboxEventRow,
    `SELECT e.id::int AS id, e.tenant_id, e.aggregate_id, e.event_type, e.payload
     FROM inventory.outbox_events e
     WHERE e.id > COALESCE(
       (SELECT last_event_id FROM core.event_cursors WHERE consumer_name = $1), 0
     )
     ORDER BY e.id ASC
     LIMIT $2`,
    [consumerName, limit],
  );
}

export async function upsertOutboxCursor(
  tx: DbClient,
  consumerName: string,
  lastEventId: number,
): Promise<void> {
  await tx.query(
    `INSERT INTO core.event_cursors (consumer_name, last_event_id, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (consumer_name) DO UPDATE
       SET last_event_id = GREATEST(core.event_cursors.last_event_id, EXCLUDED.last_event_id),
           updated_at = now()`,
    [consumerName, lastEventId],
  );
}
