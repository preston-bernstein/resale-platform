import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createPgPool } from '#generic/db.js';
import { parseEnv } from '#generic/env.js';
import { createLogger, newRunId } from '#generic/logging/logger.js';
import { discoverDomainMigrationDirs, runGooseMigrations } from '#generic/migrations/migrate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(
  __dirname,
  __dirname.includes(`${path.sep}dist${path.sep}`) ? '../../../..' : '../../..',
);

const migrateEnvSchema = z.object({
  MIGRATOR_DATABASE_URL: z.string().min(1),
  REPO_ROOT: z.string().default(defaultRepoRoot),
  LOG_LEVEL: z.string().default('info'),
  RUN_ID: z.string().optional(),
});

const env = parseEnv(migrateEnvSchema);
const runId = newRunId(env.RUN_ID);
const startedAt = Date.now();
const log = createLogger('migrate', { level: env.LOG_LEVEL, runId });
const pool = createPgPool({
  connectionString: env.MIGRATOR_DATABASE_URL,
  applicationName: 'resale-migrate',
  max: 2,
  onError: (err) =>
    log.error({ event: 'db.pool.error', run_id: runId, err }, 'idle migrator pool client error'),
});

try {
  const dirs = await discoverDomainMigrationDirs(env.REPO_ROOT);
  const applied = await runGooseMigrations(pool, dirs);
  log.info(
    {
      event: 'migration.completed',
      run_id: runId,
      outcome: 'ok',
      items_processed: applied.length,
      applied_count: applied.length,
      applied,
      duration_ms: Date.now() - startedAt,
    },
    'migrations complete',
  );
} catch (err) {
  log.error(
    {
      event: 'migration.failed',
      run_id: runId,
      outcome: 'failed',
      duration_ms: Date.now() - startedAt,
      err,
    },
    'migrations failed',
  );
  process.exitCode = 1;
} finally {
  await pool.close();
}
