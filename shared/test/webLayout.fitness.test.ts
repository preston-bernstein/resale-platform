import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE = path.join(REPO_ROOT, 'web/src');
const MAX_DIRECT_FILES = 20;

async function sourceFiles(): Promise<string[]> {
  const entries = await readdir(SOURCE, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(SOURCE, path.join(entry.parentPath, entry.name)));
}

it('keeps the web app in web/, split into app, features and shared', async () => {
  expect(existsSync(path.join(REPO_ROOT, 'apps/web/package.json'))).toBe(false);
  const folders = (await readdir(SOURCE, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  expect(folders.sort()).toEqual(['app', 'features', 'shared']);
});

it('gives every web feature an index and keeps folders under the size warning', async () => {
  const features = await readdir(path.join(SOURCE, 'features'));
  expect(
    features.filter((name) => !existsSync(path.join(SOURCE, 'features', name, 'index.ts'))),
  ).toEqual([]);
  const folders = (await sourceFiles()).map((file) => path.dirname(file));
  const filesIn = (folder: string) => folders.filter((other) => other === folder).length;
  expect([...new Set(folders)].filter((folder) => filesIn(folder) >= MAX_DIRECT_FILES)).toEqual([]);
});

it('keeps query keys in the option functions, not in invalidation literals', async () => {
  const code = (await sourceFiles()).filter(
    (file) => /\.tsx?$/.test(file) && !file.includes('.test.'),
  );
  const literal: string[] = [];
  for (const file of code) {
    const text = await readFile(path.join(SOURCE, file), 'utf8');
    if (/invalidateQueries\(\{\s*queryKey:\s*\[/.test(text)) literal.push(file);
  }
  expect(literal).toEqual([]);
  expect(existsSync(path.join(SOURCE, 'shared/api/queries.ts'))).toBe(false);
});
