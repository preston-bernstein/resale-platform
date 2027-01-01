import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { DbClient } from '../src/generic/db.js';
import {
  discoverDomainMigrationDirs,
  runGooseMigrations,
} from '../src/generic/migrations/migrate.js';
import { executionModeColumn, queryRow } from '../src/product/dbRows.js';
import { createTestDb } from './pgTestDb.js';

const answering = (row: Record<string, unknown>): DbClient => ({
  query: () => Promise.resolve({ rows: [row as never], rowCount: 1 }),
});

describe('database rows are validated at the query', () => {
  it('rejects a row that does not match, naming the column and not the value', async () => {
    const tx = answering({ execution_mode: 'private-value' });
    const schema = z.object({ execution_mode: executionModeColumn });
    const err = await queryRow(tx, schema, 'SELECT 1').catch((e: unknown) => e as Error);
    expect(String((err as Error).message)).toContain('execution_mode');
    expect(String((err as Error).message)).not.toContain('private-value');
  });

  it('returns the value types the pg driver returns in production', async () => {
    const ctx = await createTestDb();
    const res = await ctx.pool.query(
      `SELECT 5::bigint AS big, 1.50::numeric AS num, now() AS at, '2030-01-02'::date AS day`,
    );
    await ctx.pool.close();
    expect(res.rows[0]).toMatchObject({ big: '5', num: '1.50' });
    expect(res.rows[0]?.['at']).toBeInstanceOf(Date);
    expect(res.rows[0]?.['day']).toBeInstanceOf(Date);
  });
});

describe('the migration ledger query', () => {
  it('reads its own applied rows on a second run', async () => {
    const ctx = await createTestDb();
    const dirs = await discoverDomainMigrationDirs(path.resolve(import.meta.dirname, '../..'));
    await expect(runGooseMigrations(ctx.pool, dirs)).resolves.toStrictEqual([]);
    await ctx.pool.close();
  });
});
