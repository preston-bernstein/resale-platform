import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = path.join(REPO_ROOT, 'scripts/restoreSmoke.sh');

function run(args: string[]) {
  return spawnSync('bash', [SCRIPT, ...args], { encoding: 'utf8' });
}

describe('scripts/restoreSmoke.sh', () => {
  it('fails with a clear message when the backup dir has no dump', () => {
    const empty = mkdtempSync(path.join(tmpdir(), 'restore-empty-'));
    const res = run([empty]);
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('no dump found');
  });

  it('fails with a usage message when no directory is given', () => {
    const res = run([]);
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('usage:');
  });

  it('fails when the directory does not exist', () => {
    const res = run(['/nonexistent/backups']);
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('not a directory');
  });
});
