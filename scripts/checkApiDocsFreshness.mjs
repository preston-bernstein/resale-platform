import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const COMMITTED_DIR = path.join(REPO_ROOT, 'docs', 'api');

async function listFilesRecursive(root, base = root) {
  const entries = await readdir(root, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(full, base)));
    } else {
      files.push(path.relative(base, full));
    }
  }
  return files.sort();
}

const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'resale-typedoc-check-'));
try {
  const typedocBin = path.join(REPO_ROOT, 'node_modules', '.bin', 'typedoc');
  execFileSync(typedocBin, ['--options', 'docs/typedoc.json', '--out', tmpDir], {
    cwd: REPO_ROOT,
    stdio: 'pipe',
  });

  const expectedFiles = await listFilesRecursive(tmpDir);
  const actualFiles = await listFilesRecursive(COMMITTED_DIR);
  if (JSON.stringify(expectedFiles) !== JSON.stringify(actualFiles)) {
    process.stderr.write(
      'Generated API docs in docs/api/ do not match current public exports. Run: npm run docs:api\n',
    );
    process.exit(1);
  }
  for (const rel of expectedFiles) {
    const expected = await readFile(path.join(tmpDir, rel), 'utf8');
    const actual = await readFile(path.join(COMMITTED_DIR, rel), 'utf8');
    if (expected !== actual) {
      process.stderr.write(`Generated API doc drift in docs/api/${rel}. Run: npm run docs:api\n`);
      process.exit(1);
    }
  }
  process.stdout.write(`TypeDoc API docs are up to date (${expectedFiles.length} files).\n`);
} finally {
  await rm(tmpDir, { recursive: true, force: true });
}
