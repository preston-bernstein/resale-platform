import { z } from 'zod';
import type { DbClient } from '#generic/db.js';
import type { ChannelId } from '#product/coreTypes.js';
import { channelIdColumn, jsonObjectColumn, queryRow, queryRows } from '#product/dbRows.js';

const saleConflictRow = z.object({
  id: z.string(),
  item_id: z.string(),
  item_title: z.string(),
  winning_channel: channelIdColumn,
  conflicting_channel: channelIdColumn,
  conflicting_order_ref: z.string().nullable(),
  details: jsonObjectColumn,
  resolved_at: z.string().nullable(),
  created_at: z.string(),
}) satisfies z.ZodType<SaleConflictRow>;
export interface SaleConflictRow {
  id: string;
  item_id: string;
  item_title: string;
  winning_channel: ChannelId;
  conflicting_channel: ChannelId;
  conflicting_order_ref: string | null;
  details: Record<string, unknown>;
  resolved_at: string | null;
  created_at: string;
}

export interface ListingsDashboardCounts {
  openManualTasks: number;
  urgentDelistTasks: number;
  openConflicts: number;
  pendingSyncJobs: number;
}

const dashboardCountsRow = z.object({
  open_tasks: z.number().int(),
  urgent_delists: z.number().int(),
  open_conflicts: z.number().int(),
  pending_jobs: z.number().int(),
});

export async function listSaleConflictRows(
  tx: DbClient,
  onlyOpen = true,
): Promise<SaleConflictRow[]> {
  return queryRows(
    tx,
    saleConflictRow,
    `SELECT sc.id, sc.item_id, i.title AS item_title, sc.winning_channel, sc.conflicting_channel,
            sc.conflicting_order_ref, sc.details, sc.resolved_at::text AS resolved_at,
            sc.created_at::text AS created_at
     FROM listings.sale_conflicts sc
     JOIN inventory.items i ON i.id = sc.item_id
     WHERE ($1 = false OR sc.resolved_at IS NULL)
     ORDER BY sc.created_at DESC
     LIMIT 50`,
    [onlyOpen],
  );
}

export async function resolveSaleConflictRow(
  tx: DbClient,
  conflictId: string,
  resolutionNote: string,
): Promise<boolean> {
  const res = await tx.query(
    `UPDATE listings.sale_conflicts
     SET resolved_at = COALESCE(resolved_at, now()),
         details = details || jsonb_build_object('resolutionNote', $2::text)
     WHERE id = $1`,
    [conflictId, resolutionNote],
  );
  return (res.rowCount ?? 0) > 0;
}

export async function queryListingsDashboardCounts(tx: DbClient): Promise<ListingsDashboardCounts> {
  const res = await queryRow(
    tx,
    dashboardCountsRow,
    `SELECT
       (SELECT count(*)::int FROM listings.manual_tasks WHERE status = 'open') AS open_tasks,
       (SELECT count(*)::int FROM listings.manual_tasks WHERE status = 'open' AND task_type = 'delist') AS urgent_delists,
       (SELECT count(*)::int FROM listings.sale_conflicts WHERE resolved_at IS NULL) AS open_conflicts,
       (SELECT count(*)::int FROM listings.sync_jobs WHERE status = 'pending') AS pending_jobs`,
  );
  const row = res;
  return {
    openManualTasks: row?.open_tasks ?? 0,
    urgentDelistTasks: row?.urgent_delists ?? 0,
    openConflicts: row?.open_conflicts ?? 0,
    pendingSyncJobs: row?.pending_jobs ?? 0,
  };
}
