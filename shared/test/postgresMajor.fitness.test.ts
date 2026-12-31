import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

// WHY: production runs PostgreSQL 17 (pg-version-pinned). A newer test server accepts SQL that
// production rejects.
const PRODUCTION_MAJOR = '17';

describe('the test database', () => {
  it('runs the production PostgreSQL major', async () => {
    const db = new PGlite();
    const res = await db.query<{ server_version: string }>('show server_version');
    await db.close();
    expect(res.rows[0]?.server_version.split('.')[0]).toBe(PRODUCTION_MAJOR);
  });
});
