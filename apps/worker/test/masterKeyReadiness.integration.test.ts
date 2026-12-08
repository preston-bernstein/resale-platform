import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp } from '../src/worker.js';
import { loadMasterKeyRing } from '../src/workerSecrets.js';

describe('apps/worker — /readyz reflects master key loading', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  async function readyStatus(masterKeyFile: string | undefined): Promise<number> {
    const keyRing = await loadMasterKeyRing({ masterKeyFile });
    const app = await createOperatorApiApp(ctx.pool, {
      loggerEnabled: false,
      keyRing,
      masterKeyFile,
    });
    try {
      return (await app.inject({ method: 'GET', url: '/readyz' })).statusCode;
    } finally {
      await app.close();
    }
  }

  it('returns 503 when MASTER_KEY_FILE is set but unreadable', async () => {
    expect(await readyStatus('/nonexistent/master_key.hex')).toBe(503);
  });

  it('returns 200 when the key file loads', async () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'mk-')), 'master_key.hex');
    writeFileSync(file, 'ab'.repeat(32));
    expect(await readyStatus(file)).toBe(200);
  });

  it('returns 200 when no MASTER_KEY_FILE is configured', async () => {
    expect(await readyStatus(undefined)).toBe(200);
  });
});
