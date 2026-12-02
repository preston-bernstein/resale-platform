import type { DbClient } from '#generic/db.js';
import type { ItemStatus } from '#product/coreTypes.js';
import { type CsvExportFormat, renderInventoryCsv } from '../core/csvExport.js';
import { queryExportableInventoryItems } from '../repo/listingExportRepo.js';

export async function exportInventoryCsv(
  tx: DbClient,
  options: { format: CsvExportFormat; status?: ItemStatus | 'all' },
): Promise<{ filename: string; csv: string; rowCount: number }> {
  const items = await queryExportableInventoryItems(tx, options.status ?? 'all');
  return renderInventoryCsv(items, options.format);
}
