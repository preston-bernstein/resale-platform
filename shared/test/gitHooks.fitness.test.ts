// The hooks are version-controlled in .githooks/ (pack rule ts-hooks-and-ci). Each one hands over to lefthook.
// core.hooksPath is set per worktree, so a checkout on a branch without .githooks keeps the hooks it already has.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOOKS = ['pre-commit', 'commit-msg', 'pre-push'];

// A hook that runs this suite exports GIT_DIR, which would point these git calls at the real repository.
const cleanEnv = (): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
});

let base: string;
let repo: string;
let calls: string;

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd, env: cleanEnv(), encoding: 'utf8', stdio: 'pipe' }).trim();

const script = (file: string, body: string): void => {
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
};

const commit = (cwd: string): void => {
  git(
    cwd,
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@example.com',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'x',
  );
};

const install = (cwd: string): void => {
  execFileSync('bash', ['scripts/installHooks.sh'], { cwd, env: cleanEnv(), stdio: 'pipe' });
};

const hooksPath = (cwd: string): string =>
  spawnSync('git', ['config', '--get', 'core.hooksPath'], {
    cwd,
    env: cleanEnv(),
    encoding: 'utf8',
  }).stdout.trim();

const addWorktree = (name: string, branch: string): string => {
  const dir = path.join(base, name);
  git(repo, 'worktree', 'add', '-q', '-b', branch, dir);
  return dir;
};

beforeEach(() => {
  base = mkdtempSync(path.join(tmpdir(), 'githooks-'));
  repo = path.join(base, 'main');
  calls = path.join(base, 'calls');
  mkdirSync(path.join(repo, 'scripts'), { recursive: true });
  git(repo, 'init', '-q');
  commit(repo);
  git(repo, 'branch', 'old');
  for (const dir of ['.githooks', 'scripts']) {
    if (existsSync(path.join(ROOT, dir)))
      cpSync(path.join(ROOT, dir), path.join(repo, dir), { recursive: true });
  }
  git(repo, 'add', '.');
  commit(repo);
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('the hooks in .githooks', () => {
  const runHook = (hook: string, env: NodeJS.ProcessEnv): number | null =>
    spawnSync(path.join(repo, '.githooks', hook), ['arg'], {
      cwd: repo,
      env: { ...cleanEnv(), ...env },
    }).status;

  it.each(HOOKS)('%s hands over to lefthook and keeps its exit code', (hook) => {
    const fake = path.join(base, 'lefthook');
    script(fake, `echo "$*" > "${calls}"\nexit 3`);

    expect(runHook(hook, { LEFTHOOK_BIN: fake })).toBe(3);
    expect(execFileSync('cat', [calls], { encoding: 'utf8' }).trim()).toBe(
      `run --no-auto-install ${hook} arg`,
    );
  });

  it.each(HOOKS)('%s fails when lefthook is missing', (hook) => {
    expect(runHook(hook, { LEFTHOOK_BIN: '', PATH: '/usr/bin:/bin' })).toBe(127);
  });
});

describe('scripts/installHooks.sh', () => {
  it('turns .githooks on in a fresh clone', () => {
    install(repo);
    expect(hooksPath(repo)).toBe('.githooks');
  });

  it('turns .githooks on for one linked worktree only', () => {
    script(path.join(repo, '.git/hooks/pre-commit'), `echo old >> "${calls}"`);
    const old = addWorktree('old-wt', 'feat/old');
    git(old, 'reset', '-q', '--hard', 'old');

    install(addWorktree('new-wt', 'feat/new'));

    expect(hooksPath(path.join(base, 'new-wt'))).toBe('.githooks');
    expect(hooksPath(repo)).toBe('');
    expect(hooksPath(old)).toBe('');
    commit(old);
    expect(execFileSync('cat', [calls], { encoding: 'utf8' }).trim()).toBe('old');
  });

  it('leaves a main checkout that already has hooks alone', () => {
    script(path.join(repo, '.git/hooks/pre-commit'), 'exit 0');
    install(repo);
    expect(hooksPath(repo)).toBe('');
  });

  it('never replaces a hooks path someone else set', () => {
    git(repo, 'config', 'core.hooksPath', 'elsewhere');
    install(repo);
    expect(hooksPath(repo)).toBe('elsewhere');
  });
});
