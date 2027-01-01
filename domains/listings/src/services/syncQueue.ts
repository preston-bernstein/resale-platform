import { type DbClient, PG_ERROR_CODES } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { scrubSecrets } from '#product/scrub.js';
import {
  backoffOrDeadLetterJob,
  type ClaimedSyncJob,
  claimSingleSyncJobRow,
  completeSyncJob,
  findSyncJobExecutionContext,
  insertSyncJobRow,
  reapExpiredLeases,
  rescheduleJobForCooldown,
} from '../repo/syncJobRepo.js';
import type { SyncJobType } from '../types.js';

export {
  type ClaimedSyncJob,
  completeSyncJob,
  findSyncJobExecutionContext as getSyncJobExecutionContext,
  reapExpiredLeases,
};

const SYNC_PRIORITY_DELIST = 1;
const SYNC_PRIORITY_RECONCILE = 5;
const SYNC_PRIORITY_DEFAULT = 10;
const DEFAULT_LEASE_SECONDS = 120;
const MAX_CLAIM_RETRIES = 3;

export function enqueueSyncJob(
  tx: DbClient,
  params: {
    channelListingId: string;
    jobType: SyncJobType;
    priority?: number;
    idempotencyKey: string;
    runAfter?: Date;
  },
): Promise<{ inserted: boolean; id?: number }> {
  const idempotencyKey = params.idempotencyKey.trim();
  if (idempotencyKey.length === 0) {
    throw new ValidationError('idempotencyKey must be a non-empty string');
  }
  const priority = params.priority ?? resolveDefaultSyncPriority(params.jobType);
  assertPositiveSafeInt(priority, 'priority');
  const runAfter = params.runAfter ?? new Date();
  assertValidDate(runAfter, 'runAfter');
  return insertSyncJobRow(tx, {
    channelListingId: params.channelListingId,
    jobType: params.jobType,
    priority,
    idempotencyKey,
    runAfterIso: runAfter.toISOString(),
  });
}

/**
 * Claims the highest-priority runnable job using `FOR UPDATE SKIP LOCKED` +
 * per-listing serialization (`SAVEPOINT`-guarded `23505` retry) as `resale_worker_dispatcher`.
 */
export async function claimNextSyncJob(
  tx: DbClient,
  leaseSeconds = DEFAULT_LEASE_SECONDS,
): Promise<ClaimedSyncJob | null> {
  assertPositiveSafeInt(leaseSeconds, 'leaseSeconds');
  await reapExpiredLeases(tx);

  for (let retry = 0; retry < MAX_CLAIM_RETRIES; retry++) {
    await tx.query('SAVEPOINT claim_sync_job');
    try {
      const claimed = await claimSingleSyncJobRow(tx, leaseSeconds);
      await tx.query('RELEASE SAVEPOINT claim_sync_job');
      return claimed;
    } catch (err) {
      await tx.query('ROLLBACK TO SAVEPOINT claim_sync_job');
      await tx.query('RELEASE SAVEPOINT claim_sync_job');
      if ((err as { code?: string }).code === PG_ERROR_CODES.UNIQUE_VIOLATION) continue;
      throw err;
    }
  }
  return null;
}

/**
 * Reschedules a failed job with exponential backoff, or moves to `dead_letter`
 * if non-retryable or max attempts reached.
 */
export async function failOrRescheduleSyncJob(
  tx: DbClient,
  jobId: number,
  rawError: string,
  options?: { retryable?: boolean; cooldownUntil?: Date },
): Promise<'pending' | 'dead_letter'> {
  const scrubbed = scrubSecrets(rawError);
  if (options?.cooldownUntil) {
    assertValidDate(options.cooldownUntil, 'cooldownUntil');
    await rescheduleJobForCooldown(tx, jobId, options.cooldownUntil.toISOString(), scrubbed);
    return 'pending';
  }
  return backoffOrDeadLetterJob(tx, jobId, options?.retryable ?? true, scrubbed);
}

export type SyncJobExecutor = (params: {
  tx: DbClient;
  jobId: number;
  channelListingId: string;
  jobType: SyncJobType;
}) => Promise<void>;

/**
 * Processes a claimed sync job inside a tenant-pinned transaction: marks `assisted`
 * listings `awaiting_manual`, fails orphaned jobs non-retryably, or executes/completes API jobs.
 */
export async function processClaimedSyncJob(
  tx: DbClient,
  jobId: number,
  channelListingId: string,
  executor?: SyncJobExecutor,
): Promise<'completed' | 'awaiting_manual' | 'dead_letter'> {
  const row = await findSyncJobExecutionContext(tx, channelListingId, jobId);
  if (!row) {
    await failOrRescheduleSyncJob(tx, jobId, 'Channel listing not found', { retryable: false });
    return 'dead_letter';
  }
  if (row.execution_mode === 'assisted') {
    await completeSyncJob(tx, jobId, 'awaiting_manual');
    return 'awaiting_manual';
  }
  if (executor) {
    await executor({ tx, jobId, channelListingId, jobType: row.job_type });
  }
  await completeSyncJob(tx, jobId, 'completed');
  return 'completed';
}

function assertPositiveSafeInt(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new ValidationError(`${label} must be a positive safe integer, got ${value}`, {
      [label]: value,
    });
  }
}

function assertValidDate(date: Date, label: string): void {
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError(`${label} must be a valid Date`);
  }
}

function resolveDefaultSyncPriority(jobType: SyncJobType): number {
  if (jobType === 'delist' || jobType === 'pause') return SYNC_PRIORITY_DELIST;
  if (jobType === 'reconcile') return SYNC_PRIORITY_RECONCILE;
  return SYNC_PRIORITY_DEFAULT;
}
