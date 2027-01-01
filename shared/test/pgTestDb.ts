import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import pgDriver, { type QueryResultRow } from 'pg';
import sharp from 'sharp';
import {
  type DbClient,
  type DbPool,
  type QueryResult,
  withRoleTx,
  withTenantTx,
} from '../src/generic/db.js';
import {
  discoverDomainMigrationDirs,
  runGooseMigrations,
} from '../src/generic/migrations/migrate.js';
import type { ItemCategory, ItemStatus } from '../src/product/coreTypes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

// WHY: PGlite parses some types differently from `pg` (bigint, date), so tests use the driver's parsers.
const pgDriverParsers = Object.fromEntries(
  [...Object.values(pgDriver.types.builtins), 1007, 1009, 1015, 1016].map((oid) => [
    oid,
    pgDriver.types.getTypeParser(oid),
  ]),
);

function wrapPGlite(pg: PGlite): DbPool {
  const poolObj: DbPool = {
    async query<T extends QueryResultRow = QueryResultRow>(
      sql: string,
      params?: readonly unknown[],
    ): Promise<QueryResult<T>> {
      const res = await pg.query<T>(sql, params ? [...params] : undefined);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql: string): Promise<void> {
      await pg.exec(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      return pg.transaction(async (pgliteTx) => {
        const tx: DbClient = {
          async query<R extends QueryResultRow = QueryResultRow>(
            sql: string,
            params?: readonly unknown[],
          ): Promise<QueryResult<R>> {
            const res = await pgliteTx.query<R>(sql, params ? [...params] : undefined);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
        };
        return fn(tx);
      });
    },
    async withDedicatedClient<T>(fn: (client: DbPool) => Promise<T>): Promise<T> {
      return fn(poolObj);
    },
    async close(): Promise<void> {
      await pg.close();
    },
  };
  return poolObj;
}

export interface TestDbContext {
  pool: DbPool;
  pglite: PGlite;
  tenantA: string;
  tenantB: string;
  asTenant<T>(tenantId: string, fn: (tx: DbClient) => Promise<T>): Promise<T>;
  asRole<T>(role: string, fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

export async function expectSqlReject(
  tx: DbClient,
  fn: () => Promise<unknown>,
  pattern?: RegExp,
): Promise<void> {
  await tx.query('SAVEPOINT expect_err');
  try {
    let failed = false;
    try {
      await fn();
    } catch (err) {
      failed = true;
      if (pattern && !pattern.test(String(err))) {
        throw new Error(`Expected SQL error matching ${pattern}, got: ${String(err)}`, {
          cause: err,
        });
      }
    }
    if (!failed) {
      throw new Error(`Expected SQL operation to fail${pattern ? ` matching ${pattern}` : ''}`);
    }
  } finally {
    await tx.query('ROLLBACK TO SAVEPOINT expect_err');
    await tx.query('RELEASE SAVEPOINT expect_err');
  }
}

export async function withTempDir<T>(prefix: string, fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(os.tmpdir(), prefix));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Generates a real JPEG image containing genuine EXIF metadata via Sharp for metadata-stripping tests.
 */
export async function buildTestJpegWithExif(exifMarker: string): Promise<Buffer> {
  return sharp({
    create: { width: 4, height: 4, channels: 3, background: { r: 180, g: 60, b: 40 } },
  })
    .jpeg({ quality: 90 })
    .withExif({ IFD0: { ImageDescription: exifMarker } })
    .toBuffer();
}

export async function insertTestItem(
  tx: DbClient,
  params: {
    category?: ItemCategory;
    title: string;
    status?: ItemStatus;
    listingPriceCents?: number | null;
    floorPriceCents?: number | null;
    autoAcceptPriceCents?: number | null;
  },
): Promise<string> {
  const res = await tx.query<{ id: string }>(
    `INSERT INTO inventory.items (
       category, title, status, listing_price_cents, floor_price_cents, auto_accept_price_cents
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      params.category ?? 'general',
      params.title,
      params.status ?? 'Unlisted',
      params.listingPriceCents ?? null,
      params.floorPriceCents ?? null,
      params.autoAcceptPriceCents ?? null,
    ],
  );
  return res.rows[0]!.id;
}

export async function createTestDb(): Promise<TestDbContext> {
  const pglite = new PGlite({ extensions: { citext }, parsers: pgDriverParsers });
  const pool = wrapPGlite(pglite);
  const migDirs = await discoverDomainMigrationDirs(REPO_ROOT);
  await runGooseMigrations(pool, migDirs);

  const tenantA = '11111111-1111-4111-8111-111111111111';
  const tenantB = '22222222-2222-4222-8222-222222222222';

  await pool.exec(`
    INSERT INTO core.tenants (id, slug, email, display_name) VALUES
      ('${tenantA}', 'alice', 'alice@homelab.local', 'Alice Reseller'),
      ('${tenantB}', 'bob',   'bob@homelab.local',   'Bob Reseller');

    SELECT inventory.seed_default_vocab('${tenantA}');
    SELECT inventory.seed_default_vocab('${tenantB}');

    CREATE ROLE nocodb_tenant_alice NOLOGIN IN ROLE nocodb_tenant_group;
    CREATE ROLE nocodb_tenant_bob   NOLOGIN IN ROLE nocodb_tenant_group;

    INSERT INTO core.tenant_db_roles (db_role, tenant_id) VALUES
      ('nocodb_tenant_alice', '${tenantA}'),
      ('nocodb_tenant_bob',   '${tenantB}');
  `);

  return {
    pool,
    pglite,
    tenantA,
    tenantB,
    asTenant: (tenantId, fn) => withTenantTx(pool, tenantId, fn, { role: 'resale_app' }),
    asRole: (role, fn) => withRoleTx(pool, role, fn),
  };
}
