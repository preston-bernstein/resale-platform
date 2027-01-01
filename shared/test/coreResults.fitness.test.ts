import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// WHY: core may throw only `RangeError`, for a programmer bug; domain failures are returned.
const THROW_RE = /\bthrow\b(?!\s+new\s+RangeError\b)|\bunwrap\(/;
const COMMENT_RE = /\/\*[\s\S]*?\*\/|\/\/.*$/gm;

async function coreSources(): Promise<string[]> {
  const domains = path.join(REPO_ROOT, 'domains');
  const files = await readdir(domains, { recursive: true });
  return files
    .filter((file) => /^[^/]+\/src\/core\/.*\.ts$/.test(file) && !file.endsWith('.test.ts'))
    .map((file) => path.join(domains, file));
}

it('no domain core file throws a domain failure', async () => {
  const files = await coreSources();
  expect(files.length).toBeGreaterThan(0);
  const offenders: string[] = [];
  for (const file of files) {
    const code = (await readFile(file, 'utf8')).replaceAll(COMMENT_RE, '');
    if (THROW_RE.test(code)) offenders.push(path.relative(REPO_ROOT, file));
  }
  expect(offenders).toEqual([]);
});
