import { execFileSync } from 'node:child_process';
import { chmod, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { withTempDir } from '#test/pgTestDb.js';
import { formatDoctorReport, runDoctorChecks } from './doctor.js';

it('passes all checks in a fully configured workspace and formats readable reports', async () => {
  await withTempDir('doctor-ok-', async (dir) => {
    await writeFile(path.join(dir, '.node-version'), '24\n');
    await mkdir(path.join(dir, 'node_modules'));
    await mkdir(path.join(dir, '.git/hooks'), { recursive: true });
    await writeFile(path.join(dir, '.git/hooks/pre-commit'), '#!/bin/sh\n');
    await writeFile(path.join(dir, '.env.example'), 'A_PASS=change-me-a\nB_PASS=change-me-b\n');
    await writeFile(path.join(dir, '.env'), 'A_PASS=super_strong_1\nB_PASS=super_strong_2\n');
    await mkdir(path.join(dir, 'secrets'));
    const keyPath = path.join(dir, 'secrets/master_key.hex');
    await writeFile(keyPath, `${'ab'.repeat(32)}\n`);
    await chmod(keyPath, 0o600);

    const results = await runDoctorChecks({
      repoRoot: dir,
      nodeVersion: 'v24.16.0',
      hasCommand: () => true,
    });
    expect(results.every((r) => r.status === 'pass')).toBe(true);
    const report = formatDoctorReport(results);
    expect(report).toContain('[PASS] master-key');
    expect(report).toContain('0 failed, 0 warnings');
  });
});

it('flags outdated Node, missing deps, placeholder .env values, bad KEK permissions, and skips local secrets in --ci mode', async () => {
  await withTempDir('doctor-bad-', async (dir) => {
    await writeFile(path.join(dir, '.node-version'), '24\n');
    await writeFile(path.join(dir, '.env.example'), 'A_PASS=change-me-a\nB_PASS=change-me-b\n');
    await writeFile(path.join(dir, '.env'), 'A_PASS=change-me-a\n');
    await mkdir(path.join(dir, 'secrets'));
    const keyPath = path.join(dir, 'secrets/master_key.hex');
    await writeFile(keyPath, 'not-hex');

    const bad = await runDoctorChecks({ repoRoot: dir, nodeVersion: 'v20.0.0' });
    const byName = new Map(bad.map((r) => [r.name, r.status]));
    expect(byName.get('node-version')).toBe('fail');
    expect(byName.get('dependencies')).toBe('fail');
    expect(byName.get('lefthook')).toBe('warn');
    expect(byName.get('env-file')).toBe('fail');
    expect(byName.get('master-key')).toBe('fail');
    expect(formatDoctorReport(bad)).toContain('Fix:');

    // Overly permissive master_key.hex fails mode check
    await writeFile(keyPath, 'ab'.repeat(32));
    await chmod(keyPath, 0o644);
    const badPerm = await runDoctorChecks({ repoRoot: dir, nodeVersion: 'v24.0.0' });
    expect(badPerm.find((r) => r.name === 'master-key')?.status).toBe('fail');

    // CI mode skips .env & secrets checks
    const ciRes = await runDoctorChecks({ repoRoot: dir, ciMode: true, nodeVersion: 'v24.0.0' });
    expect(ciRes.some((r) => r.name === 'env-file' || r.name === 'master-key')).toBe(false);
  });
});

it('warns cleanly when .env and secrets/master_key.hex do not exist yet', async () => {
  await withTempDir('doctor-fresh-', async (dir) => {
    await writeFile(path.join(dir, '.node-version'), '24\n');
    await writeFile(path.join(dir, '.env.example'), 'A_PASS=change-me-a\n');
    await mkdir(path.join(dir, 'node_modules'));

    const fresh = await runDoctorChecks({ repoRoot: dir, nodeVersion: 'v24.0.0' });
    expect(fresh.find((r) => r.name === 'env-file')?.status).toBe('warn');
    expect(fresh.find((r) => r.name === 'master-key')?.status).toBe('warn');
  });
});

it('handles missing/invalid .node-version, quoted placeholders, missing .env.example, and non-file master_key', async () => {
  await withTempDir('doctor-edges-', async (dir) => {
    await writeFile(path.join(dir, '.env'), 'A_PASS="change-me-quoted"\n');
    await mkdir(path.join(dir, 'secrets/master_key.hex'), { recursive: true });

    const missingRes = await runDoctorChecks({ repoRoot: dir, nodeVersion: 'v24.0.0' });
    expect(missingRes.find((r) => r.name === 'node-version')?.status).toBe('fail');
    expect(missingRes.find((r) => r.name === 'env-file')?.status).toBe('fail');
    expect(missingRes.find((r) => r.name === 'master-key')?.status).toBe('fail');

    await writeFile(path.join(dir, '.node-version'), 'invalid\n');
    await writeFile(path.join(dir, '.env.example'), 'A_PASS=change-me-a\n');
    const invalidRes = await runDoctorChecks({ repoRoot: dir, nodeVersion: 'v24.0.0' });
    expect(invalidRes.find((r) => r.name === 'node-version')?.status).toBe('fail');
    expect(invalidRes.find((r) => r.name === 'env-file')?.detail).toContain('A_PASS');
  });
});

it('bootstraps random local .env and 0600 master_key.hex idempotently via scripts/upLocal.sh', async () => {
  await withTempDir('up-local-', async (dir) => {
    await copyFile('.env.example', path.join(dir, '.env.example'));
    await writeFile(path.join(dir, '.node-version'), '24\n');
    await mkdir(path.join(dir, 'node_modules'));
    await mkdir(path.join(dir, '.git/hooks'), { recursive: true });
    await writeFile(path.join(dir, '.git/hooks/pre-commit'), '#!/bin/sh\n');

    execFileSync('bash', ['scripts/upLocal.sh', '--init-only', '--root', dir], {
      encoding: 'utf8',
    });
    const firstEnv = await readFile(path.join(dir, '.env'), 'utf8');
    const firstKey = await readFile(path.join(dir, 'secrets/master_key.hex'), 'utf8');
    expect(firstEnv).not.toContain('=change-me-');
    expect(firstKey.trim()).toMatch(/^[0-9a-f]{64}$/);

    const checks = await runDoctorChecks({
      repoRoot: dir,
      nodeVersion: 'v24.16.0',
      hasCommand: () => true,
    });
    expect(checks.every((r) => r.status === 'pass')).toBe(true);

    // Re-running must preserve existing secrets without overwriting them
    execFileSync('bash', ['scripts/upLocal.sh', '--init-only', '--root', dir], {
      encoding: 'utf8',
    });
    expect(await readFile(path.join(dir, '.env'), 'utf8')).toBe(firstEnv);
    expect(await readFile(path.join(dir, 'secrets/master_key.hex'), 'utf8')).toBe(firstKey);
  });
});

it('accepts the version-controlled hooks once core.hooksPath points at them', async () => {
  await withTempDir('doctor-hooks-', async (dir) => {
    // A hook that runs this suite exports GIT_DIR, which would point these git calls at the real repository.
    vi.stubEnv('GIT_DIR', undefined);
    const hookCheck = async (): Promise<string | undefined> =>
      (await runDoctorChecks({ repoRoot: dir, ciMode: true })).find((r) => r.name === 'lefthook')
        ?.status;

    execFileSync('git', ['init', '-q'], { cwd: dir });
    await mkdir(path.join(dir, '.githooks'));
    await writeFile(path.join(dir, '.githooks/pre-commit'), '#!/bin/sh\n');
    expect(await hookCheck()).toBe('warn');

    execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: dir });
    expect(await hookCheck()).toBe('pass');
    vi.unstubAllEnvs();
  });
});
