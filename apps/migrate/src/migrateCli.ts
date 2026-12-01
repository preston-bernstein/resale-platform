import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createPgPool } from '#generic/db.js';
import { parseEnv } from '#generic/env.js';
import { createLogger } from '#generic/logger.js';
import { discoverDomainMigrationDirs, runGooseMigrations } from '#generic/migrate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultRepoRoot = path.resolve(
  __dirname,
  __dirname.includes(`${path.sep}dist${path.sep}`) ? '../../../..' : '../../..',
);

const migrateEnvSchema = z.object({
  MIGRATOR_DATABASE_URL: z.string().min(1),
  REPO_ROOT: z.string().default(defaultRepoRoot),
  LOG_LEVEL: z.string().default('info'),
});

const env = parseEnv(migrateEnvSchema);
const log = createLogger('migrate', { level: env.LOG_LEVEL });
const pool = createPgPool({
  connectionString: env.MIGRATOR_DATABASE_URL,
  applicationName: 'resale-migrate',
  max: 2,
  onError: (err) => log.error({ err }, 'idle migrator pool client error'),
});

try {
  const dirs = await discoverDomainMigrationDirs(env.REPO_ROOT);
  const applied = await runGooseMigrations(pool, dirs);
  log.info({ appliedCount: applied.length, applied }, 'migrations complete');
} catch (err) {
  log.error({ err }, 'migrations failed');
  process.exitCode = 1;
} finally {
  await pool.close();
}
