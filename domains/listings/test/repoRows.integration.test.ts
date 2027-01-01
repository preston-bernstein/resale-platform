import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import {
  asDispatcher,
  insertRow,
  probesWithoutRows,
  type RowProbes,
  rowQueryNames,
} from '#test/rowProbe.js';
import * as automation from '../src/repo/automationJobRepo.js';
import * as conflicts from '../src/repo/conflictRepo.js';
import * as exports_ from '../src/repo/listingExportRepo.js';
import * as listings from '../src/repo/listingRepo.js';
import * as tasks from '../src/repo/manualTaskRepo.js';
import * as operator from '../src/repo/operatorListingRepo.js';
import * as leases from '../src/repo/syncJobLeaseRepo.js';
import * as jobs from '../src/repo/syncJobRepo.js';

const REPO_DIR = fileURLToPath(new URL('../src/repo', import.meta.url));

async function seedAutomationListing(tx: DbClient, itemId: string, full: boolean) {
  const externalListingId = `auto-${full ? 'full' : 'sparse'}`;
  const automationListingId = await insertRow(tx, 'listings.channel_listings', {
    item_id: itemId,
    channel: 'fb_marketplace',
    execution_mode: 'automated',
    status: 'active',
    external_listing_id: externalListingId,
    external_url: `https://www.facebook.com/marketplace/item/${externalListingId}/`,
    ...(full ? { channel_title: 'Blue Jacket', channel_price_cents: 4500 } : {}),
  });
  return { automationListingId, externalListingId };
}

async function seedListing(tx: DbClient, full: boolean) {
  const locationId = full
    ? await insertRow(tx, 'inventory.locations', { code: 'A1', label: 'Shelf', notes: 'n' })
    : null;
  const itemId = await insertRow(tx, 'inventory.items', {
    title: 'Blue Jacket',
    category: 'clothing',
    status: 'Listed',
    listing_price_cents: 4500,
    ...(full
      ? {
          internal_sku: 'SKU-1',
          description: 'd',
          location_id: locationId,
          floor_price_cents: 3000,
          auto_accept_price_cents: 4000,
          sale_price_cents: 4200,
          sale_platform: 'ebay',
          sale_date: '2030-01-02',
        }
      : {}),
  });
  const listingId = await insertRow(tx, 'listings.channel_listings', {
    item_id: itemId,
    channel: 'ebay',
    execution_mode: 'api',
    status: 'active',
    ...(full ? { external_listing_id: 'x1', external_url: 'https://e.test/x1' } : {}),
  });
  const auto = await seedAutomationListing(tx, itemId, full);
  return { itemId, listingId, ...auto };
}

async function seed(tx: DbClient, _tenant: string, full: boolean) {
  const { itemId, listingId, automationListingId, externalListingId } = await seedListing(tx, full);
  await insertRow(tx, 'listings.channel_listings', {
    item_id: itemId,
    channel: 'poshmark',
    execution_mode: 'assisted',
    status: 'active',
  });
  const taskId = await seedTasksAndJobs(tx, itemId, listingId, full);
  return {
    itemId,
    listingId,
    automationListingId,
    externalListingId,
    taskId: taskId.taskId,
    jobId: taskId.jobId,
  };
}

async function seedTasksAndJobs(tx: DbClient, itemId: string, listingId: string, full: boolean) {
  const taskId = await insertRow(tx, 'listings.manual_tasks', {
    channel_listing_id: listingId,
    task_type: 'delist',
    ...(full
      ? {
          status: 'completed',
          payload_snapshot: '{"a":1}',
          submitted_external_url: 'https://e.test/t',
        }
      : {}),
  });
  await insertRow(tx, 'listings.manual_tasks', {
    channel_listing_id: listingId,
    task_type: 'publish',
    status: full ? 'open' : 'completed',
  });
  await insertRow(tx, 'listings.sale_conflicts', {
    item_id: itemId,
    winning_channel: 'ebay',
    conflicting_channel: 'poshmark',
    ...(full ? { conflicting_order_ref: 'o', details: '{"a":1}' } : {}),
  });
  const jobId = await insertRow(tx, 'listings.sync_jobs', {
    channel_listing_id: listingId,
    job_type: 'publish',
    idempotency_key: 'k1',
    status: 'running',
  });
  await insertRow(tx, 'listings.sync_jobs', {
    channel_listing_id: listingId,
    job_type: 'delist',
    idempotency_key: 'k2',
    run_after: '2000-01-01T00:00:00Z',
  });
  return { taskId, jobId: Number(jobId) };
}

const taskProbes = (ids: Awaited<ReturnType<typeof seed>>): RowProbes => {
  const { itemId, listingId, taskId } = ids;
  return {
    listSaleConflictRows: (tx) => conflicts.listSaleConflictRows(tx),
    queryListingsDashboardCounts: (tx) => conflicts.queryListingsDashboardCounts(tx),
    queryExportableInventoryItems: (tx) => exports_.queryExportableInventoryItems(tx, 'all'),
    queryActiveItemsForEmailMatch: (tx) => exports_.queryActiveItemsForEmailMatch(tx),
    lockItemForSale: (tx) => listings.lockItemForSale(tx, itemId),
    insertSaleConflict: (tx) =>
      listings.insertSaleConflict(tx, {
        itemId,
        winningChannel: 'ebay',
        conflictingChannel: 'etsy',
        conflictingOrderRef: 'r',
        details: {},
      }),
    findActiveSiblingListings: (tx) => listings.findActiveSiblingListings(tx, itemId, 'ebay'),
    insertUrgentManualDelistTask: (tx) => listings.insertUrgentManualDelistTask(tx, listingId, {}),
    listUnreconciledCompletedManualTasks: (tx) =>
      asDispatcher(tx, () => tasks.listUnreconciledCompletedManualTasks(tx)),
    lockManualTask: (tx) => tasks.lockManualTask(tx, taskId),
    lockListingAndItemStatus: (tx) => tasks.lockListingAndItemStatus(tx, listingId),
  };
};

const queueProbes = (ids: Awaited<ReturnType<typeof seed>>): RowProbes => {
  const { itemId, listingId, taskId, jobId } = ids;
  // WHY: a claim needs a pending job on a listing with no running one, so the running one finishes.
  const claim = async (tx: DbClient) => {
    await jobs.completeSyncJob(tx, jobId);
    return asDispatcher(tx, () => leases.claimSingleSyncJobRow(tx, 30));
  };
  return {
    listManualTaskRows: (tx) => operator.listManualTaskRows(tx, 'all'),
    findManualTaskRow: (tx) => operator.findManualTaskRow(tx, taskId),
    findItemListingSnapshot: (tx) => operator.findItemListingSnapshot(tx, itemId),
    upsertChannelListingRow: (tx) =>
      operator.upsertChannelListingRow(tx, {
        itemId,
        channel: 'etsy',
        executionMode: 'api',
        status: 'draft',
      }),
    insertManualTaskRow: (tx) =>
      operator.insertManualTaskRow(tx, {
        channelListingId: listingId,
        taskType: 'pause',
        urgency: 'low',
        payloadSnapshot: {},
      }),
    claimSingleSyncJobRow: claim,
    insertSyncJobRow: (tx) =>
      jobs.insertSyncJobRow(tx, {
        channelListingId: listingId,
        jobType: 'pause',
        priority: 1,
        idempotencyKey: 'k3',
        runAfterIso: '2030-01-01T00:00:00Z',
      }),
    backoffOrDeadLetterJob: (tx) => jobs.backoffOrDeadLetterJob(tx, jobId, true, 'e'),
    findSyncJobExecutionContext: (tx) => jobs.findSyncJobExecutionContext(tx, listingId, jobId),
    findAutomationListingContextRow: (tx) =>
      automation.findAutomationListingContextRow(tx, ids.automationListingId),
    findChannelListingByExternalIdRow: (tx) =>
      automation.findChannelListingByExternalIdRow(tx, 'fb_marketplace', ids.externalListingId),
  };
};

const probesFor = (ids: Awaited<ReturnType<typeof seed>>): RowProbes => ({
  ...taskProbes(ids),
  ...queueProbes(ids),
});

describe('every listings query reads real rows through its schema', () => {
  let ctx: TestDbContext;
  beforeAll(async () => {
    ctx = await createTestDb();
  });
  afterAll(async () => {
    await ctx.pool.close();
  });

  it.each(['sparse', 'full'] as const)('parses %s rows', async (kind) => {
    const tenant = kind === 'sparse' ? ctx.tenantA : ctx.tenantB;
    const ids = await ctx.asTenant(tenant, (tx) => seed(tx, tenant, kind === 'full'));
    const probes = probesFor(ids);
    expect(Object.keys(probes).sort((a, b) => a.localeCompare(b))).toStrictEqual(
      rowQueryNames(REPO_DIR),
    );
    await expect(probesWithoutRows(ctx.pool, tenant, probes)).resolves.toStrictEqual([]);
  });
});
