import { type AutomationRuntime, isAutomatedChannel } from '#channels';
import { type DbClient, withTenantTx } from '#generic/db.js';
import { DomainError } from '#generic/errors.js';
import {
  claimNextSyncJob,
  completeSyncJob,
  failOrRescheduleSyncJob,
  getSyncJobExecutionContext,
} from '#listings';
import { DB_ROLES } from '#product/coreTypes.js';
import { executeAutomatedListingJob } from './automationSync.js';
import type { WorkerAutomation, WorkerPools } from './workerTypes.js';

const TICK_BATCH_LIMIT = 20;
const SYNC_JOB_LEASE_SECONDS = 120;
const APP_TX_OPTIONS = { role: DB_ROLES.APP } as const;

export interface SyncJobBatchContext {
  pools: WorkerPools;
  runAsDispatcher: <T>(fn: (tx: DbClient) => Promise<T>) => Promise<T>;
  appRoleOpt?: { role: string } | undefined;
  automation?: WorkerAutomation | undefined;
  onError?: ((err: unknown, context: string) => void) | undefined;
}

function automationRuntime(ctx: SyncJobBatchContext): AutomationRuntime | undefined {
  if (!ctx.automation) return undefined;
  return {
    pool: ctx.pools.appPool,
    keyRing: ctx.automation.keyRing,
    photos: ctx.automation.photos,
    ...ctx.automation.settings,
  };
}

async function inTenant<T>(
  ctx: SyncJobBatchContext,
  tenantId: string,
  fn: (tx: DbClient) => Promise<T>,
): Promise<T> {
  return withTenantTx(ctx.pools.appPool, tenantId, fn, ctx.appRoleOpt ?? APP_TX_OPTIONS);
}

async function finishJob(
  ctx: SyncJobBatchContext,
  claimed: { id: number; tenant_id: string; channel_listing_id: string },
  runtime: AutomationRuntime | undefined,
): Promise<void> {
  const execution = await inTenant(ctx, claimed.tenant_id, (tx) =>
    getSyncJobExecutionContext(tx, claimed.channel_listing_id, claimed.id),
  );
  if (!execution) {
    await inTenant(ctx, claimed.tenant_id, (tx) =>
      failOrRescheduleSyncJob(tx, claimed.id, 'Channel listing not found', { retryable: false }),
    );
    return;
  }
  if (execution.execution_mode === 'assisted') {
    await inTenant(ctx, claimed.tenant_id, (tx) =>
      completeSyncJob(tx, claimed.id, 'awaiting_manual'),
    );
    return;
  }
  if (
    runtime &&
    execution.execution_mode === 'automated' &&
    isAutomatedChannel(execution.channel)
  ) {
    await executeAutomatedListingJob({
      runtime,
      tenantId: claimed.tenant_id,
      channelListingId: claimed.channel_listing_id,
      jobType: execution.job_type,
    });
  }
  await inTenant(ctx, claimed.tenant_id, (tx) => completeSyncJob(tx, claimed.id));
}

async function processOne(
  ctx: SyncJobBatchContext,
  runtime: AutomationRuntime | undefined,
): Promise<boolean> {
  const claimed = await ctx.runAsDispatcher((tx) => claimNextSyncJob(tx, SYNC_JOB_LEASE_SECONDS));
  if (!claimed) return false;
  try {
    await finishJob(ctx, claimed, runtime);
  } catch (err) {
    await handleJobFailure(ctx, claimed, err);
  }
  return true;
}

async function handleJobFailure(
  ctx: SyncJobBatchContext,
  claimed: { id: number; tenant_id: string },
  err: unknown,
): Promise<void> {
  ctx.onError?.(err, `sync_job:${claimed.id}`);
  const retryable = !(err instanceof DomainError) || err.retryable;
  const msg = err instanceof Error ? err.message : String(err);
  await inTenant(ctx, claimed.tenant_id, (tx) =>
    failOrRescheduleSyncJob(tx, claimed.id, msg, { retryable }),
  ).catch((reErr: unknown) => ctx.onError?.(reErr, `sync_job_reschedule:${claimed.id}`));
}

export async function drainSyncJobBatch(ctx: SyncJobBatchContext): Promise<number> {
  const runtime = automationRuntime(ctx);
  let processed = 0;
  for (let i = 0; i < TICK_BATCH_LIMIT; i++) {
    if (!(await processOne(ctx, runtime))) break;
    processed++;
  }
  return processed;
}
