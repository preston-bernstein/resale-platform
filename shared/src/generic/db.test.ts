import type { Pool, PoolClient } from 'pg';
import { expect, it, vi } from 'vitest';
import {
  assertPgRole,
  assertUuid,
  createPgPool,
  isPgErrorCode,
  PG_ERROR_CODES,
  requireFirstRow,
  withRoleTx,
  withTenantTx,
  wrapPgPool,
} from './db.js';

it('validates UUIDs and PostgreSQL role names strictly', () => {
  expect(assertUuid('550E8400-E29B-41D4-A716-446655440000', 'tenantId')).toBe(
    '550e8400-e29b-41d4-a716-446655440000',
  );
  expect(() => assertUuid('not-a-uuid', 'tenantId')).toThrow('Invalid UUID for tenantId');

  expect(assertPgRole('resale_app')).toBe('resale_app');
  expect(() => assertPgRole('resale_app; DROP TABLE items')).toThrow(
    'Invalid PostgreSQL role name',
  );
});

it('detects PostgreSQL error codes safely across arbitrary thrown values', () => {
  expect(
    isPgErrorCode({ code: PG_ERROR_CODES.UNIQUE_VIOLATION }, PG_ERROR_CODES.UNIQUE_VIOLATION),
  ).toBe(true);
  expect(isPgErrorCode({ code: '22P02' }, PG_ERROR_CODES.UNIQUE_VIOLATION)).toBe(false);
  expect(isPgErrorCode(new Error('plain'), PG_ERROR_CODES.UNIQUE_VIOLATION)).toBe(false);
  expect(isPgErrorCode(null, PG_ERROR_CODES.UNIQUE_VIOLATION)).toBe(false);
  expect(requireFirstRow([{ id: 'a' }], 'test')).toEqual({ id: 'a' });
  expect(() => requireFirstRow([], 'emptyCheck')).toThrow(/Expected row from query \(emptyCheck\)/);
});

function fakeDb() {
  const release = vi.fn();
  const control = { failRollback: false };
  const fakeClient = {
    query: vi.fn((sql: string) => {
      if (sql === 'ROLLBACK' && control.failRollback) {
        return Promise.reject(new Error('socket closed during rollback'));
      }
      return Promise.resolve({ rows: [{ ok: true }], rowCount: 1 });
    }),
    release,
  } as unknown as PoolClient;
  const fakePgPool = {
    query: vi.fn(() => Promise.resolve({ rows: [{ ok: true }], rowCount: 1 })),
    connect: vi.fn(() => Promise.resolve(fakeClient)),
    end: vi.fn(async () => {
      /* no-op */
    }),
  } as unknown as Pool;
  return { db: wrapPgPool(fakePgPool), release, control, fakePgPool };
}

it('runs plain queries and dedicated clients, evicting a client that fails', async () => {
  const { db, release } = fakeDb();
  expect((await db.query('SELECT 1')).rowCount).toBe(1);
  await db.exec('SELECT 2');
  await db.withDedicatedClient!(async (dedicated) => {
    await dedicated.exec('SELECT pg_advisory_lock(1)');
    await dedicated.query('SELECT pg_advisory_unlock(1)');
  });
  expect(release).toHaveBeenLastCalledWith(false);
  await expect(
    db.withDedicatedClient!(() => {
      return Promise.reject(new Error('advisory failure'));
    }),
  ).rejects.toThrow('advisory failure');
  expect(release).toHaveBeenLastCalledWith(true);
});

it('commits tenant and role-only transactions', async () => {
  const { db, release } = fakeDb();
  const res = await withTenantTx(
    db,
    '550e8400-e29b-41d4-a716-446655440000',
    async (tx) => tx.query('SELECT 3'),
    { role: 'resale_app' },
  );
  expect(res.rowCount).toBe(1);
  expect(release).toHaveBeenLastCalledWith(false);

  await withRoleTx(db, 'resale_worker_dispatcher', async (tx) => tx.query('SELECT 4'));
  expect(release).toHaveBeenLastCalledWith(false);
});

it('keeps the client when ROLLBACK is healthy and destroys it when ROLLBACK also throws', async () => {
  const { db, release, control, fakePgPool } = fakeDb();
  await expect(
    db.transaction(() => {
      return Promise.reject(new Error('domain failure'));
    }),
  ).rejects.toThrow('domain failure');
  expect(release).toHaveBeenLastCalledWith(false);

  control.failRollback = true;
  await expect(
    db.transaction(() => {
      return Promise.reject(new Error('original db failure'));
    }),
  ).rejects.toThrow('original db failure');
  expect(release).toHaveBeenLastCalledWith(true);

  await db.close();
  expect(fakePgPool.end).toHaveBeenCalledTimes(1);
});

it('creates a hardened pool with idle error listener that never crashes the process', async () => {
  const errors: Error[] = [];
  const pool = createPgPool({
    connectionString: 'postgres://localhost:5432/nonexistent_unit_test_db',
    applicationName: 'unit-test-app',
    max: 2,
    onError: (err) => errors.push(err),
  });

  // Verify we can close cleanly without connecting and without unhandled EventEmitter errors
  await pool.close();
  expect(errors).toEqual([]);
});
