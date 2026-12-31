import { describe, expect, it } from 'vitest';
import * as columns from '../src/product/dbRows.js';
import { createTestDb } from './pgTestDb.js';

const CHECKED_BY: readonly (readonly [string, readonly string[]])[] = [
  ['channels.connections.environment', columns.environmentColumn.options],
  ['channels.connections.execution_mode', columns.executionModeColumn.options],
  ['inventory.items.status', columns.itemStatusColumn.options],
  ['inventory.items.category', columns.itemCategoryColumn.options],
  ['listings.channel_listings.status', columns.listingStatusColumn.options],
  ['listings.manual_tasks.task_type', columns.manualTaskTypeColumn.options],
  ['listings.sync_jobs.job_type', columns.syncJobTypeColumn.options],
  ['negotiation.reservations.kind', columns.reservationKindColumn.options],
  ['negotiation.threads.binding_mode', columns.bindingModeColumn.options],
];

const sorted = (values: Iterable<string>) => [...values].sort((a, b) => a.localeCompare(b));

describe('column enums match the migrations', () => {
  it('lists the same values as each CHECK constraint and the channel seed', async () => {
    const ctx = await createTestDb();
    for (const [name, options] of CHECKED_BY) {
      const [schema, table, column] = name.split('.');
      const res = await ctx.pool.query(
        `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c
         JOIN pg_attribute a ON a.attrelid = c.conrelid AND c.conkey = ARRAY[a.attnum]
         WHERE c.contype = 'c' AND c.conrelid = $1::regclass AND a.attname = $2`,
        [`${schema}.${table}`, column],
      );
      const def = res.rows.map((row) => String(row['def'])).join(' ');
      const allowed = [...def.matchAll(/'([^']*)'::text/g)].map((match) => String(match[1]));
      expect({ name, values: sorted(allowed) }).toStrictEqual({ name, values: sorted(options) });
    }
    const channels = await ctx.pool.query('SELECT id FROM core.channels');
    await ctx.pool.close();
    expect(sorted(channels.rows.map((row) => String(row['id'])))).toStrictEqual(
      sorted(columns.channelIdColumn.options),
    );
  });
});
