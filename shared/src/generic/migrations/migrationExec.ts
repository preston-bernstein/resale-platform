import { z } from 'zod';
import type { DbDedicatedClient } from '../db.js';

/**
 * Splits a NO TRANSACTION migration into statements. PostgreSQL runs several statements in one
 * message as one transaction, and CREATE INDEX CONCURRENTLY refuses to run in one. The files that
 * need this hold no semicolon inside a statement.
 */
function splitStatements(sql: string): string[] {
  return sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

export interface PendingMigration {
  filename: string;
  upSql: string;
  checksum: string;
}

async function recordApplied(
  client: DbDedicatedClient,
  migration: PendingMigration,
): Promise<void> {
  await client.query(
    `INSERT INTO public.schema_migrations_applied (filename, checksum) VALUES ($1, $2)`,
    [migration.filename, migration.checksum],
  );
}

const invalidIndexRow = z.object({ name: z.string() });

// WHY: a concurrent build that fails leaves the index behind, marked invalid and unused.
async function assertNoInvalidIndex(client: DbDedicatedClient, filename: string): Promise<void> {
  const res = await client.query(
    `SELECT indexrelid::regclass::text AS name FROM pg_index WHERE NOT indisvalid`,
  );
  const names = res.rows.map((row) => invalidIndexRow.parse(row).name);
  if (names.length > 0) {
    throw new Error(
      `${filename} left an invalid index; drop it and run again: ${names.join(', ')}`,
    );
  }
}

export async function execWithoutTx(
  client: DbDedicatedClient,
  migration: PendingMigration,
): Promise<void> {
  try {
    for (const statement of splitStatements(migration.upSql)) await client.exec(statement);
    await assertNoInvalidIndex(client, migration.filename);
    await recordApplied(client, migration);
  } finally {
    await client.exec('RESET lock_timeout; RESET statement_timeout');
  }
}

export async function execMigrationTx(
  client: DbDedicatedClient,
  migration: PendingMigration,
): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.exec(migration.upSql);
    await recordApplied(client, migration);
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // WHY: Preserve the original migration error if ROLLBACK also fails on a broken connection.
    }
    throw err;
  }
}
