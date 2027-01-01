import { z } from 'zod';
import {
  type AutomatedChannel,
  type AutomationRequest,
  type AutomationRuntime,
  ConnectorPlatformError,
  isAutomatedChannel,
  runAutomatedOperation,
} from '#channels';
import { type DbClient, withTenantTx } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import {
  type AutomationListingContextRow,
  deferAutomationListing,
  loadAutomationListingContext,
  recordAutomationMutation,
  recordAutomationPublish,
  type SyncJobType,
} from '#listings';
import { DB_ROLES } from '#product/coreTypes.js';

const publishResultSchema = z.object({
  externalListingId: z.string().min(1),
  externalUrl: z.string().url().optional(),
});
const APP_TX_OPTIONS = { role: DB_ROLES.APP } as const;

export interface AutomationSyncJobParams {
  runtime: AutomationRuntime;
  tenantId: string;
  channelListingId: string;
  jobType: SyncJobType;
}

function priceFor(context: AutomationListingContextRow): number {
  const price = context.listing_price_cents ?? context.channel_price_cents;
  if (price === null) throw new ValidationError('Listing has no price for automated publishing');
  return price;
}

function createRequest(context: AutomationListingContextRow): AutomationRequest {
  return {
    kind: 'create',
    payload: {
      itemId: context.item_id,
      title: context.title,
      description: context.description ?? '',
      conditionLabel: 'Good',
      priceCents: priceFor(context),
      photoKeys: context.photo_keys,
    },
  };
}

function requestFor(context: AutomationListingContextRow, jobType: SyncJobType): AutomationRequest {
  if (jobType === 'publish') return createRequest(context);
  const externalListingId = context.external_listing_id;
  if (!externalListingId) {
    if (jobType === 'reconcile') return createRequest(context);
    throw new ValidationError(`Listing ${context.channel_listing_id} has no external listing id`);
  }
  if (jobType === 'reconcile') {
    return {
      kind: 'update',
      externalListingId,
      itemId: context.item_id,
      patch: {
        title: context.title,
        description: context.description ?? '',
        priceCents: priceFor(context),
      },
    };
  }
  return { kind: jobType, externalListingId, itemId: context.item_id };
}

function applyPublishResult(
  tx: DbClient,
  channel: AutomatedChannel,
  context: AutomationListingContextRow,
  result: unknown,
): Promise<void> {
  const parsed = publishResultSchema.safeParse(result);
  if (!parsed.success) {
    throw new ConnectorPlatformError(channel, 'NO_LISTING_ID', 'listing id missing from result');
  }
  return recordAutomationPublish(tx, {
    channelListingId: context.channel_listing_id,
    externalListingId: parsed.data.externalListingId,
    externalUrl: parsed.data.externalUrl ?? null,
    priceCents: priceFor(context),
    title: context.title,
  });
}

interface ApplyRunParams {
  runtime: AutomationRuntime;
  tenantId: string;
  context: AutomationListingContextRow;
  jobType: SyncJobType;
  run: { mode: string; reason: string | null; result: unknown };
}

function applyRun(params: ApplyRunParams): Promise<void> {
  const { runtime, tenantId, context, jobType, run } = params;
  return withTenantTx(
    runtime.pool,
    tenantId,
    async (tx) => {
      if (run.mode !== 'live') {
        await deferAutomationListing(tx, {
          channelListingId: context.channel_listing_id,
          reason: `automation dry run (${run.reason ?? 'unknown'})`,
        });
        return;
      }
      if (jobType === 'publish') {
        if (!isAutomatedChannel(context.channel)) return;
        await applyPublishResult(tx, context.channel, context, run.result);
        return;
      }
      await recordAutomationMutation(tx, {
        channelListingId: context.channel_listing_id,
        jobType,
      });
    },
    APP_TX_OPTIONS,
  );
}

export async function executeAutomatedListingJob(params: AutomationSyncJobParams): Promise<void> {
  const context = await withTenantTx(
    params.runtime.pool,
    params.tenantId,
    (tx) => loadAutomationListingContext(tx, params.channelListingId),
    APP_TX_OPTIONS,
  );
  if (context?.execution_mode !== 'automated' || !isAutomatedChannel(context.channel)) return;
  const channel = context.channel;
  const run = await runAutomatedOperation({
    runtime: params.runtime,
    tenantId: params.tenantId,
    channel,
    request: requestFor(context, params.jobType),
  });
  await applyRun({
    runtime: params.runtime,
    tenantId: params.tenantId,
    context,
    jobType: params.jobType,
    run,
  });
}
