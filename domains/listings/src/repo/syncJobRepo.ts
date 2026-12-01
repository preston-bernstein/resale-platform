import type { DbClient } from '#generic/db.js';
import type { SyncJobType } from '../types.js';

export {
  type ClaimedSyncJob,
  claimSingleSyncJobRow,
  reapExpiredLeases,
} from './syncJobLeaseRepo.js';

export async function insertSyncJobRow(
  tx: DbClient,
  params: {
    channelListingId: string;
    jobType: SyncJobType;
    priority: number;
    idempotencyKey: string;
    runAfterIso: string;
  },
): Promise<{ inserted: boolean; id?: number }> {
  const res = await tx.query<{ id: string }>(
    `INSERT INTO listings.sync_jobs (channel_listing_id, job_type, priority, idempotency_key, run_after)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (tenant_id, idempotency_key) WHERE status IN ('pending','running') DO NOTHING
     RETURNING id`,
    [
      params.channelListingId,
      params.jobType,
      params.priority,
      params.idempotencyKey,
      params.runAfterIso,
    ],
  );
  const first = res.rows[0];
  if (!first) return { inserted: false };
  return { inserted: true, id: Number(first.id) };
}

export async function completeSyncJob(
  tx: DbClient,
  jobId: number,
  finalStatus: 'completed' | 'awaiting_manual' = 'completed',
): Promise<boolean> {
  const res = await tx.query(
    `UPDATE listings.sync_jobs
     SET status = $2, locked_until = NULL, last_error = NULL
     WHERE id = $1 AND status = 'running'`,
    [jobId, finalStatus],
  );
  return (res.rowCount ?? 0) > 0;
}

export async function rescheduleJobForCooldown(
  tx: DbClient,
  jobId: number,
  cooldownUntilIso: string,
  scrubbedError: string,
): Promise<void> {
  await tx.query(
    `UPDATE listings.sync_jobs
     SET status = 'pending',
         attempts = GREATEST(0, attempts - 1),
         locked_until = NULL,
         run_after = $2,
         last_error = $3
     WHERE id = $1 AND status = 'running'`,
    [jobId, cooldownUntilIso, scrubbedError],
  );
}

export async function backoffOrDeadLetterJob(
  tx: DbClient,
  jobId: number,
  retryable: boolean,
  scrubbedError: string,
): Promise<'pending' | 'dead_letter'> {
  const res = await tx.query<{ status: 'pending' | 'dead_letter' }>(
    `UPDATE listings.sync_jobs
     SET status = CASE WHEN NOT $2 OR attempts >= max_attempts THEN 'dead_letter' ELSE 'pending' END,
         locked_until = NULL,
         run_after = now() + (POWER(2, LEAST(attempts, 6)) * interval '15 seconds'),
         last_error = $3
     WHERE id = $1 AND status = 'running'
     RETURNING status`,
    [jobId, retryable, scrubbedError],
  );
  return res.rows[0]?.status ?? 'dead_letter';
}

export async function findSyncJobExecutionContext(
  tx: DbClient,
  channelListingId: string,
  jobId: number,
): Promise<{ execution_mode: string; job_type: SyncJobType } | null> {
  const res = await tx.query<{ execution_mode: string; job_type: SyncJobType }>(
    `SELECT cl.execution_mode, sj.job_type
     FROM listings.channel_listings cl
     JOIN listings.sync_jobs sj ON sj.channel_listing_id = cl.id AND sj.id = $2
     WHERE cl.id = $1`,
    [channelListingId, jobId],
  );
  return res.rows[0] ?? null;
}
