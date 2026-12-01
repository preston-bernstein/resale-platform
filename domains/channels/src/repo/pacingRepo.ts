import type { DbClient } from '#generic/db.js';

export type PacingActionKind = 'poshmark_delist' | 'poshmark_share' | 'tier2_action' | 'api_call';

export async function findLatestPacingOccurrence(
  tx: DbClient,
  params: {
    connectionId: string;
    itemId?: string;
    actionKind: PacingActionKind;
    cooldownDays: number;
  },
): Promise<Date | null> {
  const res = await tx.query<{ occurred_at: string }>(
    `SELECT occurred_at
     FROM channels.pacing_events
     WHERE connection_id = $1
       AND ($2::uuid IS NULL OR item_id = $2::uuid)
       AND action_kind = $3
       AND occurred_at > now() - ($4 * interval '1 day')
     ORDER BY occurred_at DESC
     LIMIT 1`,
    [params.connectionId, params.itemId ?? null, params.actionKind, params.cooldownDays],
  );
  const latest = res.rows[0];
  return latest ? new Date(latest.occurred_at) : null;
}

export async function countPacingEventsInWindow(
  tx: DbClient,
  params: {
    connectionId: string;
    actionKind: PacingActionKind;
    windowHours: number;
  },
): Promise<number> {
  const res = await tx.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt
     FROM channels.pacing_events
     WHERE connection_id = $1
       AND action_kind = $2
       AND occurred_at > now() - ($3 * interval '1 hour')`,
    [params.connectionId, params.actionKind, params.windowHours],
  );
  return Number(res.rows[0]?.cnt ?? '0');
}

export async function recordPacingEvent(
  tx: DbClient,
  connectionId: string,
  actionKind: PacingActionKind,
  itemId?: string,
): Promise<void> {
  await tx.query(
    `INSERT INTO channels.pacing_events (connection_id, item_id, action_kind)
     VALUES ($1, $2, $3)`,
    [connectionId, itemId ?? null, actionKind],
  );
}
