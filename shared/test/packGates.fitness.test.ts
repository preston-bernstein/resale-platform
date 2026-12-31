// The hook and CI run the gates that match this repo through the pinned gate bundle (core pack, core-gates-fetched
// and core-gates-matching).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');

const REUSABLE =
  /uses:\s*preston-bernstein\/ci-workflows\/\.github\/workflows\/gates\.yml@([0-9a-f]{40})\b/g;
// Gate scripts the bundle supplies; a copy in scripts/ would drift from the pinned one.
const COPIES = [
  'core-validate.sh',
  'shell-validate.sh',
  'writing-validate.sh',
  'logging-check.py',
  'obs-check.py',
  'git-workflow-validate.sh',
  'gw-check.py',
  'commitlint.config.json',
];

describe('the gates run through the pinned bundle', () => {
  it('runs every matching gate in the pre-push hook', () => {
    expect(read('lefthook.yml')).toMatch(/scripts\/gates\.sh run --matching\b/);
  });

  it('calls the reusable gates workflow at the pinned commit', () => {
    const pinned = /^GATES_SHA=([0-9a-f]{40})$/m.exec(read('.gates-pin'))?.[1];
    const shas = readdirSync(path.join(ROOT, '.github/workflows'))
      .flatMap((name) => [...read(`.github/workflows/${name}`).matchAll(REUSABLE)])
      .map((match) => match[1]);
    expect(pinned).toBeDefined();
    expect([...new Set(shas)]).toEqual([pinned]);
  });

  it('has the gate runner', () => {
    expect(existsSync(path.join(ROOT, 'scripts/gates.sh'))).toBe(true);
  });

  it.each(COPIES)('has no copy of scripts/%s', (script) => {
    expect(existsSync(path.join(ROOT, 'scripts', script))).toBe(false);
  });
});
