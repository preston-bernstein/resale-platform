import type { QueryResultRow } from 'pg';
import { z } from 'zod';

export const PG_ERROR_CODES = {
  UNIQUE_VIOLATION: '23505',
} as const;

export function isPgErrorCode(err: unknown, code: string): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === code
  );
}

/**
 * Extracts the first row from a query expected to return at least one row (e.g. `INSERT ... RETURNING`),
 * replacing unsafe `!` non-null assertions with an explicit runtime check.
 */
export function requireFirstRow<T>(rows: readonly T[], context: string): T {
  const first = rows[0];
  if (first === undefined) {
    throw new Error(`Expected row from query (${context})`);
  }
  return first;
}

export interface QueryResult<T extends QueryResultRow = QueryResultRow> {
  rows: T[];
  rowCount: number | null;
}

export interface DbClient {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>>;
}

export interface DbDedicatedClient extends DbClient {
  exec(sql: string): Promise<void>;
}

export interface DbPool extends DbClient {
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  withDedicatedClient?<T>(fn: (client: DbDedicatedClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const uuidSchema = z.string().uuid();
const pgRoleSchema = z.string().regex(/^[a-z_][a-z0-9_]{0,62}$/);

export function assertUuid(value: string, label = 'id'): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid UUID for ${label}`);
  }
  return parsed.data.toLowerCase();
}

export function assertPgRole(role: string): string {
  const parsed = pgRoleSchema.safeParse(role);
  if (!parsed.success) {
    throw new Error(`Invalid PostgreSQL role name: ${role}`);
  }
  return parsed.data;
}

/**
 * Runs `fn` inside a PostgreSQL transaction strictly bound to `tenantId`
 * via transaction-local `set_config('app.current_tenant_id', $1, true)`.
 */
export async function withTenantTx<T>(
  pool: DbPool,
  tenantId: string,
  fn: (tx: DbClient) => Promise<T>,
  options?: { role?: string },
): Promise<T> {
  const safeTenantId = assertUuid(tenantId, 'tenantId');
  const safeRole = options?.role ? assertPgRole(options.role) : undefined;
  return pool.transaction(async (tx) => {
    if (safeRole) {
      await tx.query(`SET LOCAL ROLE "${safeRole}"`);
    }
    await tx.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [safeTenantId]);
    return fn(tx);
  });
}

/**
 * Runs `fn` inside a PostgreSQL transaction under a specific database role without
 * binding a tenant GUC (e.g., dispatcher, webhook ingestor, or pinned per-tenant UI roles).
 */
export async function withRoleTx<T>(
  pool: DbPool,
  role: string,
  fn: (tx: DbClient) => Promise<T>,
): Promise<T> {
  const safeRole = assertPgRole(role);
  return pool.transaction(async (tx) => {
    await tx.query(`SET LOCAL ROLE "${safeRole}"`);
    return fn(tx);
  });
}
