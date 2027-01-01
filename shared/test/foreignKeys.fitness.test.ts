import { describe, expect, it } from 'vitest';
import { createTestDb } from './pgTestDb.js';

// WHY: PostgreSQL does not index a foreign key, so a delete or update of the parent scans the child
// (pg-fk-indexes).
const UNINDEXED_FOREIGN_KEYS = `
SELECT con.conrelid::regclass::text || ' ' || pg_get_constraintdef(con.oid) AS fk
FROM pg_constraint con
WHERE con.contype = 'f'
  AND NOT EXISTS (
    SELECT 1 FROM pg_index idx
    WHERE idx.indrelid = con.conrelid AND idx.indpred IS NULL
      AND (idx.indkey::int2[])[0:cardinality(con.conkey) - 1] @> con.conkey
  )
ORDER BY 1`;

describe('the foreign keys', () => {
  it('each have an index that leads with their columns', async () => {
    const ctx = await createTestDb();
    const res = await ctx.pool.query(UNINDEXED_FOREIGN_KEYS);
    await ctx.pool.close();
    expect(res.rows.map((row) => String(row['fk']))).toEqual([]);
  });
});
