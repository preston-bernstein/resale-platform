import { z } from 'zod';
import { createPgPool } from '#generic/db.js';
import { parseEnv } from '#generic/env.js';
import { createLogger, newRunId } from '#generic/logger.js';
import { migrateLegacySqliteToPostgres } from '#inventory';

const legacyMigrateEnvSchema = z.object({
  MIGRATOR_DATABASE_URL: z.string().min(1),
  LEGACY_SQLITE_PATH: z.string().optional(),
  LEGACY_PHOTOS_DIR: z.string().optional(),
  TARGET_MEDIA_DIR: z.string().optional(),
  LOG_LEVEL: z.string().default('info'),
});

const env = parseEnv(legacyMigrateEnvSchema);
const runId = newRunId();
const startedAt = Date.now();
const sqlitePath = (process.argv[2] ?? env.LEGACY_SQLITE_PATH ?? '').trim();
const log = createLogger('migrate-legacy', { level: env.LOG_LEVEL });

if (!sqlitePath) {
  log.error(
    { event: 'migration.legacy.invalid_args', run_id: runId },
    'Pass <path/to/inventory.db> as an argument or set LEGACY_SQLITE_PATH',
  );
  process.exit(1);
}

const pool = createPgPool({
  connectionString: env.MIGRATOR_DATABASE_URL,
  applicationName: 'resale-migrate-legacy',
  onError: (err) =>
    log.error(
      { event: 'db.pool.error', run_id: runId, err },
      'idle legacy migrator pool client error',
    ),
});
try {
  const summary = await migrateLegacySqliteToPostgres({
    sqlitePath,
    legacyPhotosDir: env.LEGACY_PHOTOS_DIR,
    targetMediaDir: env.TARGET_MEDIA_DIR,
    pgPool: pool,
  });
  log.info(
    {
      event: 'migration.legacy.completed',
      run_id: runId,
      summary,
      duration_ms: Date.now() - startedAt,
    },
    'legacy SQLite migration complete',
  );
} catch (err) {
  log.error(
    { event: 'migration.legacy.failed', run_id: runId, duration_ms: Date.now() - startedAt, err },
    'legacy SQLite migration failed',
  );
  process.exitCode = 1;
} finally {
  await pool.close();
}
