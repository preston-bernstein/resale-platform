import type { Pool, PoolClient } from 'pg';
import { describe, expect, it, vi } from 'vitest';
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

describe('shared/generic/db — PostgreSQL Pool, Guards & Rollback Resilience', () => {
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
    expect(() => requireFirstRow([], 'emptyCheck')).toThrow(
      /Expected row from query \(emptyCheck\)/,
    );
  });

  it('commits, rolls back cleanly, and evicts broken clients when ROLLBACK fails', async () => {
    const release = vi.fn();
    let failRollback = false;

    const fakeClient = {
      query: vi.fn(async (sql: string) => {
        if (sql === 'ROLLBACK' && failRollback) {
          throw new Error('socket closed during rollback');
        }
        return { rows: [{ ok: true }], rowCount: 1 };
      }),
      release,
    } as unknown as PoolClient;

    const fakePgPool = {
      query: vi.fn(async () => ({ rows: [{ ok: true }], rowCount: 1 })),
      connect: vi.fn(async () => fakeClient),
      end: vi.fn(async () => {}),
    } as unknown as Pool;

    const db = wrapPgPool(fakePgPool);
    expect((await db.query('SELECT 1')).rowCount).toBe(1);
    await db.exec('SELECT 2');
    await db.withDedicatedClient!(async (dedicated) => {
      await dedicated.exec('SELECT pg_advisory_lock(1)');
      await dedicated.query('SELECT pg_advisory_unlock(1)');
    });
    expect(release).toHaveBeenLastCalledWith(false);
    await expect(
      db.withDedicatedClient!(async () => {
        throw new Error('advisory failure');
      }),
    ).rejects.toThrow('advisory failure');
    expect(release).toHaveBeenLastCalledWith(true);

    // Successful transaction with tenant + role
    const res = await withTenantTx(
      db,
      '550e8400-e29b-41d4-a716-446655440000',
      async (tx) => tx.query('SELECT 3'),
      { role: 'resale_app' },
    );
    expect(res.rowCount).toBe(1);
    expect(release).toHaveBeenLastCalledWith(false);

    // Role-only transaction
    await withRoleTx(db, 'resale_worker_dispatcher', async (tx) => tx.query('SELECT 4'));
    expect(release).toHaveBeenLastCalledWith(false);

    // Failed transaction with healthy ROLLBACK keeps client in pool (release(false))
    await expect(
      db.transaction(async () => {
        throw new Error('domain failure');
      }),
    ).rejects.toThrow('domain failure');
    expect(release).toHaveBeenLastCalledWith(false);

    // Failed transaction where ROLLBACK also throws preserves original error & destroys client (release(true))
    failRollback = true;
    await expect(
      db.transaction(async () => {
        throw new Error('original db failure');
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
});
