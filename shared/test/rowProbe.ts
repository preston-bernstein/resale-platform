import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type DbClient, type DbPool, withTenantTx } from '../src/generic/db.js';

const ROLLBACK = new Error('probe rollback');

/** Runs the rest of a probe as the worker's dispatcher role, as production does for that query. */
export const asDispatcher = async <T>(tx: DbClient, probe: () => Promise<T>): Promise<T> => {
  await tx.query('SET LOCAL ROLE resale_worker_dispatcher');
  return probe();
};

/** The exported functions under `repoDir` that parse rows, so a new query cannot go untested. */
export function rowQueryNames(repoDir: string): string[] {
  const names: string[] = [];
  for (const file of readdirSync(repoDir).filter((name) => name.endsWith('Repo.ts'))) {
    const source = readFileSync(path.join(repoDir, file), 'utf8');
    for (const block of source.split(/^export (?=(?:async )?function )/m).slice(1)) {
      const name = /function (\w+)/.exec(block)?.[1];
      if (name && /\bqueryRows?\(/.test(block)) names.push(name);
    }
  }
  return names.sort((a, b) => a.localeCompare(b));
}

export type RowProbes = Record<string, (tx: DbClient) => Promise<unknown>>;

const isEmpty = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === false ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/**
 * Runs each probe in its own rolled-back transaction and returns the names that read no row.
 * A row of the wrong shape throws, naming the probe.
 */
export async function probesWithoutRows(
  pool: DbPool,
  tenantId: string,
  probes: RowProbes,
): Promise<string[]> {
  const empty: string[] = [];
  for (const [name, probe] of Object.entries(probes)) {
    try {
      await withTenantTx(
        pool,
        tenantId,
        async (tx) => {
          if (isEmpty(await probe(tx))) empty.push(name);
          throw ROLLBACK;
        },
        { role: 'resale_app' },
      );
    } catch (err) {
      if (err !== ROLLBACK) throw new Error(`${name}: ${String(err)}`, { cause: err });
    }
  }
  return empty;
}

/** Inserts one row and returns its `id` as text, or `''` for a table without one. */
export async function insertRow(
  tx: DbClient,
  table: string,
  row: Record<string, unknown>,
): Promise<string> {
  const columns = Object.keys(row);
  const slots = columns.map((_, i) => `$${i + 1}`).join(', ');
  const res = await tx.query(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${slots}) RETURNING *`,
    Object.values(row),
  );
  return String(res.rows[0]?.['id'] ?? '');
}
