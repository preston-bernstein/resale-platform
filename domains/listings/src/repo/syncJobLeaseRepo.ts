import type { DbClient } from '#generic/db.js';
import type { SyncJobType } from '../types.js';

export interface ClaimedSyncJob {
  id: number;
  tenant_id: string;
  channel_listing_id: string;
  job_type: SyncJobType;
  priority: number;
  attempts: number;
  max_attempts: number;
}

/**
 * Reaps crashed `running` jobs whose `locked_until` visibility lease has expired
 * using ordered `FOR UPDATE SKIP LOCKED` to avoid lock contention/deadlocks across workers.
 */
export async function reapExpiredLeases(tx: DbClient): Promise<number> {
  const res = await tx.query(
    `WITH expired AS (
       SELECT id
       FROM listings.sync_jobs
       WHERE status = 'running' AND locked_until < now()
       ORDER BY id ASC
       FOR UPDATE SKIP LOCKED
     )
     UPDATE listings.sync_jobs j
     SET status = CASE WHEN j.attempts >= j.max_attempts THEN 'dead_letter' ELSE 'pending' END,
         locked_until = NULL,
         last_error = CASE
           WHEN j.attempts >= j.max_attempts THEN COALESCE(j.last_error, 'Lease expired after max attempts')
           ELSE j.last_error
         END
     FROM expired
     WHERE j.id = expired.id`,
  );
  return res.rowCount ?? 0;
}

export async function claimSingleSyncJobRow(
  tx: DbClient,
  leaseSeconds: number,
): Promise<ClaimedSyncJob | null> {
  const res = await tx.query<Omit<ClaimedSyncJob, 'id'> & { id: string }>(
    `WITH candidate AS (
       SELECT j.id
       FROM listings.sync_jobs j
       WHERE j.status = 'pending'
         AND j.run_after <= now()
         AND NOT EXISTS (
           SELECT 1
           FROM listings.sync_jobs r
           WHERE r.tenant_id = j.tenant_id
             AND r.channel_listing_id = j.channel_listing_id
             AND r.status = 'running'
         )
       ORDER BY j.priority ASC, j.run_after ASC, j.id ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED
     )
     UPDATE listings.sync_jobs j
     SET status = 'running',
         attempts = j.attempts + 1,
         locked_until = now() + ($1 * interval '1 second')
     FROM candidate
     WHERE j.id = candidate.id
     RETURNING j.id, j.tenant_id, j.channel_listing_id, j.job_type, j.priority, j.attempts, j.max_attempts`,
    [leaseSeconds],
  );
  const row = res.rows[0];
  return row ? { ...row, id: Number(row.id) } : null;
}
