import { writeFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { DbDedicatedClient, DbPool } from '../src/generic/db.js';
import { runGooseMigrations } from '../src/generic/migrations/migrate.js';
import { withTempDir } from './pgTestDb.js';

const MIGRATION = `-- +goose NO TRANSACTION
-- +goose Up
-- A comment with a semicolon; it is not a statement.
SET lock_timeout = '5s';
CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_buyer_idx
ON orders (buyer);
`;

function recordingPool(invalidIndexes: string[]) {
  const sent: string[] = [];
  const client = {
    query: (sql: string) => {
      sent.push(sql);
      const rows = sql.includes('indisvalid') ? invalidIndexes.map((name) => ({ name })) : [];
      return Promise.resolve({ rows, rowCount: rows.length });
    },
    exec: (sql: string) => {
      sent.push(sql);
      return Promise.resolve();
    },
  } as unknown as DbDedicatedClient;
  return { sent, pool: client as unknown as DbPool };
}

const migrate = (pool: DbPool) =>
  withTempDir('migrate-notx-', async (dir) => {
    writeFileSync(path.join(dir, '00001_index.sql'), MIGRATION);
    return runGooseMigrations(pool, dir);
  });

describe('a NO TRANSACTION migration', () => {
  it('sends each statement on its own, with no transaction around them', async () => {
    const { sent, pool } = recordingPool([]);
    await expect(migrate(pool)).resolves.toEqual(['00001_index.sql']);
    expect(sent).not.toContain('BEGIN');
    expect(sent).toContain("SET lock_timeout = '5s'");
    expect(sent).toContain(
      'CREATE INDEX CONCURRENTLY IF NOT EXISTS orders_buyer_idx\nON orders (buyer)',
    );
  });

  it('is not recorded when it leaves an invalid index', async () => {
    const { sent, pool } = recordingPool(['orders_buyer_idx']);
    await expect(migrate(pool)).rejects.toThrow(/invalid index.*orders_buyer_idx/);
    expect(sent.filter((sql) => sql.startsWith('INSERT INTO'))).toEqual([]);
  });
});
