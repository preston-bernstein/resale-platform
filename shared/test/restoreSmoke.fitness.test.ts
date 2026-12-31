import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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

  // WHY: the image starts a socket-only server while it initializes, then restarts it. Only TCP
  // readiness means the final server is up.
  it('waits for the server over TCP before it restores', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'restore-tcp-'));
    writeFileSync(path.join(dir, 'resale.sql'), 'select 1;\n');
    const docker = path.join(dir, 'docker');
    writeFileSync(
      docker,
      `#!/bin/sh
case "$*" in
  *pg_isready*) exit 0 ;;
  *pg_database*) echo resale ;;
  *information_schema*) echo "core.tenants 1" ;;
  *) cat >/dev/null 2>&1 </dev/null ;;
esac
`.replace('exit 0 ;;', `echo "$*" > '${dir}/ready-args'; exit 0 ;;`),
    );
    chmodSync(docker, 0o755);
    const res = spawnSync('bash', [SCRIPT, dir], {
      encoding: 'utf8',
      env: { PATH: `${dir}:${process.env['PATH']}` },
    });
    expect(res.status).toBe(0);
    expect(readFileSync(path.join(dir, 'ready-args'), 'utf8')).toContain('-h 127.0.0.1');
  });
});
