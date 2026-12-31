// The PR job mutates the core files a branch changed (core-logic pack, cl-mutation-changed).
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = path.join(ROOT, 'scripts/mutateChanged.sh');

let repo: string;

const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd: repo,
    env: { PATH: process.env['PATH'] },
  });

function commit(files: readonly string[]): void {
  for (const file of files) {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    writeFileSync(path.join(repo, file), `export const name = '${file}';\n`);
  }
  git('add', '-A');
  git('commit', '-qm', 'files', '--allow-empty', '--no-verify');
}

/** Runs the script with a stub npx that records its arguments instead of starting Stryker. */
function run(): { output: string; npxArgs: string } {
  const log = path.join(repo, '.npx-args');
  writeFileSync(path.join(repo, 'npx'), `#!/bin/sh\nprintf '%s ' "$@" > '${log}'\n`);
  chmodSync(path.join(repo, 'npx'), 0o755);
  writeFileSync(log, '');
  const output = execFileSync('bash', [SCRIPT, 'base'], {
    cwd: repo,
    env: { PATH: `${repo}:${process.env['PATH']}` },
    encoding: 'utf8',
  });
  return { output, npxArgs: readFileSync(log, 'utf8').trim() };
}

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'mutate-changed-'));
  git('init', '-q', '-b', 'main');
  commit(['README.md']);
  git('branch', 'base');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

it('mutates only the changed core files that are not tests', () => {
  commit([
    'domains/listings/src/core/a.ts',
    'domains/listings/src/core/a.test.ts',
    'domains/listings/src/services/b.ts',
    'domains/inventory/src/core/c.ts',
  ]);
  expect(run().npxArgs).toBe(
    'stryker run scripts/stryker.changed.config.mjs --mutate domains/inventory/src/core/c.ts,domains/listings/src/core/a.ts',
  );
});

it('does not start Stryker when no core file changed', () => {
  commit(['domains/listings/src/services/b.ts']);
  const result = run();
  expect(result.npxArgs).toBe('');
  expect(result.output).toContain('no changed core files');
});
