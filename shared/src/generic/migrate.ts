import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { sha256Hex } from './crypto.js';
import type { DbDedicatedClient, DbPool } from './db.js';

const MIGRATION_ADVISORY_LOCK_KEY = 749_204_811;
const GOOSE_DIRECTIVES = new Set(['-- +goose StatementBegin', '-- +goose StatementEnd']);

export function extractGooseUpSql(rawSql: string): string {
  const lines = rawSql.split(/\r?\n/);
  const upStart = lines.findIndex((line) => line.trim() === '-- +goose Up');
  if (upStart === -1) return '';
  const afterUp = lines.slice(upStart + 1);
  const downIdx = afterUp.findIndex((line) => line.trim() === '-- +goose Down');
  const section = downIdx === -1 ? afterUp : afterUp.slice(0, downIdx);
  return section
    .filter((line) => !GOOSE_DIRECTIVES.has(line.trim()))
    .join('\n')
    .trim();
}

async function dirExists(p: string): Promise<boolean> {
  try {
    return (await stat(p)).isDirectory();
  } catch {
    return false;
  }
}

export async function discoverDomainMigrationDirs(repoRoot: string): Promise<string[]> {
  const dirs: string[] = [];
  const sharedMig = path.join(repoRoot, 'shared', 'migrations');
  if (await dirExists(sharedMig)) dirs.push(sharedMig);

  const domainsDir = path.join(repoRoot, 'domains');
  if (await dirExists(domainsDir)) {
    for (const domain of (await readdir(domainsDir)).sort()) {
      const migDir = path.join(domainsDir, domain, 'migrations');
      if (await dirExists(migDir)) dirs.push(migDir);
    }
  }
  return dirs;
}

function assertUniqueMigrationNames(files: readonly { filename: string }[]): void {
  const seen = new Set<string>();
  for (const m of files) {
    if (seen.has(m.filename)) {
      throw new Error(`Duplicate migration filename across domains: ${m.filename}`);
    }
    seen.add(m.filename);
  }
}

async function collectOrderedMigrations(
  dirs: readonly string[],
): Promise<{ filename: string; fullPath: string }[]> {
  const discovered: { filename: string; fullPath: string }[] = [];
  for (const dir of dirs) {
    const sqlFiles = (await readdir(dir)).filter((file) => file.endsWith('.sql'));
    for (const file of sqlFiles) {
      discovered.push({ filename: file, fullPath: path.join(dir, file) });
    }
  }
  discovered.sort((a, b) => a.filename.localeCompare(b.filename));
  assertUniqueMigrationNames(discovered);
  return discovered;
}

async function execMigrationTx(
  client: DbDedicatedClient,
  filename: string,
  upSql: string,
  checksum: string,
): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.exec(upSql);
    await client.query(
      `INSERT INTO public.schema_migrations_applied (filename, checksum) VALUES ($1, $2)`,
      [filename, checksum],
    );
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

const appliedRow = z.object({ checksum: z.string().nullable() });

async function applyMigrationIfNeeded(
  client: DbDedicatedClient,
  file: { filename: string; fullPath: string },
): Promise<boolean> {
  const upSql = extractGooseUpSql(await readFile(file.fullPath, 'utf8'));
  if (!upSql) return false;
  const checksum = sha256Hex(upSql);

  const existing = await client.query(
    `SELECT filename, checksum FROM public.schema_migrations_applied WHERE filename = $1`,
    [file.filename],
  );
  const existingRow = existing.rows[0];
  if (existingRow) {
    const stored = appliedRow.parse(existingRow).checksum;
    if (stored && stored !== checksum) {
      throw new Error(
        `Migration checksum drift detected for ${file.filename}: expected ${stored}, got ${checksum}`,
      );
    }
    return false;
  }

  await execMigrationTx(client, file.filename, upSql, checksum);
  return true;
}

/**
 * Applies forward-only Goose-format SQL migrations across all domain directories
 * with a connection-pinned `pg_advisory_lock`, per-file transactional DDL+tracking,
 * and SHA-256 checksum drift detection.
 */
export async function runGooseMigrations(
  pool: DbPool,
  migrationsDirOrDirs: string | readonly string[],
): Promise<string[]> {
  const runOnClient = async (client: DbDedicatedClient): Promise<string[]> => {
    await client.query(`SELECT pg_advisory_lock($1)`, [MIGRATION_ADVISORY_LOCK_KEY]);
    try {
      await client.exec(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations_applied (
          filename TEXT PRIMARY KEY,
          checksum TEXT,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        ALTER TABLE public.schema_migrations_applied ADD COLUMN IF NOT EXISTS checksum TEXT;
      `);
      const dirs =
        typeof migrationsDirOrDirs === 'string' ? [migrationsDirOrDirs] : migrationsDirOrDirs;
      const appliedNow: string[] = [];
      for (const file of await collectOrderedMigrations(dirs)) {
        if (await applyMigrationIfNeeded(client, file)) appliedNow.push(file.filename);
      }
      return appliedNow;
    } finally {
      try {
        await client.query(`SELECT pg_advisory_unlock($1)`, [MIGRATION_ADVISORY_LOCK_KEY]);
      } catch {
        // WHY: Preserve original migration error; withDedicatedClient destroys the session so Postgres releases the lock.
      }
    }
  };

  return pool.withDedicatedClient ? pool.withDedicatedClient(runOnClient) : runOnClient(pool);
}
