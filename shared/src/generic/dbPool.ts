import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import type { DbClient, DbDedicatedClient, DbPool, QueryResult } from './dbCore.js';

const DEFAULT_PG_MAX_CONNECTIONS = 10;
const DEFAULT_PG_CONNECTION_TIMEOUT_MS = 5_000;
const DEFAULT_PG_IDLE_TIMEOUT_MS = 30_000;
const DEFAULT_PG_STATEMENT_TIMEOUT_MS = 30_000;
const DEFAULT_PG_IDLE_TX_TIMEOUT_MS = 30_000;

export interface PgPoolOptions {
  connectionString: string;
  applicationName?: string;
  max?: number;
  connectionTimeoutMs?: number;
  idleTimeoutMs?: number;
  statementTimeoutMs?: number;
  idleInTransactionTimeoutMs?: number;
  onError?: (err: Error) => void;
}

function wrapPoolClient(client: PoolClient): DbDedicatedClient {
  return {
    async query<R extends QueryResultRow = QueryResultRow>(
      sql: string,
      params?: readonly unknown[],
    ): Promise<QueryResult<R>> {
      const res = await client.query<R>(sql, params ? [...params] : undefined);
      return { rows: res.rows, rowCount: res.rowCount };
    },
    async exec(sql: string): Promise<void> {
      await client.query(sql);
    },
  };
}

async function runPgTransaction<T>(pgPool: Pool, fn: (tx: DbClient) => Promise<T>): Promise<T> {
  const client: PoolClient = await pgPool.connect();
  let destroyClient = false;
  try {
    await client.query('BEGIN');
    const result = await fn(wrapPoolClient(client));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      destroyClient = true;
    }
    throw err;
  } finally {
    client.release(destroyClient);
  }
}

export function wrapPgPool(pgPool: Pool): DbPool {
  return {
    async query<T extends QueryResultRow = QueryResultRow>(
      sql: string,
      params?: readonly unknown[],
    ): Promise<QueryResult<T>> {
      const res = await pgPool.query<T>(sql, params ? [...params] : undefined);
      return { rows: res.rows, rowCount: res.rowCount };
    },
    async exec(sql: string): Promise<void> {
      await pgPool.query(sql);
    },
    transaction: <T>(fn: (tx: DbClient) => Promise<T>) => runPgTransaction(pgPool, fn),
    async withDedicatedClient<T>(fn: (client: DbDedicatedClient) => Promise<T>): Promise<T> {
      const client: PoolClient = await pgPool.connect();
      let hadError = false;
      try {
        return await fn(wrapPoolClient(client));
      } catch (err) {
        hadError = true;
        throw err;
      } finally {
        // WHY: Destroy the session on error so any leaked session-level advisory locks release immediately.
        client.release(hadError);
      }
    },
    async close(): Promise<void> {
      await pgPool.end();
    },
  };
}

/**
 * Creates a hardened PostgreSQL connection pool with bounded query/connection timeouts,
 * `application_name` tagging for `pg_stat_activity`, and an idle-client error listener
 * so transient PostgreSQL restarts never crash the process with an unhandled `'error'` event.
 */
export function createPgPool(options: PgPoolOptions): DbPool {
  const pgPool = new Pool({
    connectionString: options.connectionString,
    application_name: options.applicationName,
    max: options.max ?? DEFAULT_PG_MAX_CONNECTIONS,
    connectionTimeoutMillis: options.connectionTimeoutMs ?? DEFAULT_PG_CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: options.idleTimeoutMs ?? DEFAULT_PG_IDLE_TIMEOUT_MS,
    statement_timeout: options.statementTimeoutMs ?? DEFAULT_PG_STATEMENT_TIMEOUT_MS,
    idle_in_transaction_session_timeout:
      options.idleInTransactionTimeoutMs ?? DEFAULT_PG_IDLE_TX_TIMEOUT_MS,
  });
  pgPool.on('error', (err) => {
    options.onError?.(err);
  });
  return wrapPgPool(pgPool);
}
