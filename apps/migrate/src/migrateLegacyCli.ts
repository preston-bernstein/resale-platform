import { z } from 'zod';
import { createPgPool } from '#generic/db.js';
import { parseEnv } from '#generic/env.js';
import { createLogger } from '#generic/logger.js';
import { migrateLegacySqliteToPostgres } from '#inventory';

const legacyMigrateEnvSchema = z.object({
  MIGRATOR_DATABASE_URL: z.string().min(1),
  LEGACY_SQLITE_PATH: z.string().optional(),
  LEGACY_PHOTOS_DIR: z.string().optional(),
  TARGET_MEDIA_DIR: z.string().optional(),
  LOG_LEVEL: z.string().default('info'),
});

const env = parseEnv(legacyMigrateEnvSchema);
const sqlitePath = process.argv[2] ?? env.LEGACY_SQLITE_PATH;
const log = createLogger('migrate-legacy', { level: env.LOG_LEVEL });

if (!sqlitePath) {
  log.error('Pass <path/to/inventory.db> as an argument or set LEGACY_SQLITE_PATH');
  process.exit(1);
}

const pool = createPgPool({
  connectionString: env.MIGRATOR_DATABASE_URL,
  applicationName: 'resale-migrate-legacy',
  onError: (err) => log.error({ err }, 'idle legacy migrator pool client error'),
});
try {
  const summary = await migrateLegacySqliteToPostgres({
    sqlitePath,
    legacyPhotosDir: env.LEGACY_PHOTOS_DIR,
    targetMediaDir: env.TARGET_MEDIA_DIR,
    pgPool: pool,
  });
  log.info({ summary }, 'legacy SQLite migration complete');
} catch (err) {
  log.error({ err }, 'legacy SQLite migration failed');
  process.exitCode = 1;
} finally {
  await pool.close();
}
