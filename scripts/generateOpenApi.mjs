import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createOperatorApiApp } from '../apps/worker/src/operatorApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(REPO_ROOT, 'docs', 'openapi', 'operator-api.json');

const noopPool = {
  query: async () => ({ rows: [], rowCount: 0 }),
  exec: async () => {
    /* no-op: the spec is built without a database */
  },
  transaction: async () => {
    throw new Error('Not used during OpenAPI generation');
  },
  close: async () => {
    /* no-op */
  },
};

const app = await createOperatorApiApp(noopPool, { loggerEnabled: false });
try {
  const res = await app.inject({ method: 'GET', url: '/openapi.json' });
  if (res.statusCode !== 200) {
    throw new Error(`Failed to generate OpenAPI contract: HTTP ${res.statusCode}`);
  }
  const formatted = `${JSON.stringify(res.json(), null, 2)}\n`;
  await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, formatted, 'utf8');
  process.stdout.write(`Wrote ${path.relative(REPO_ROOT, OUTPUT_PATH)}\n`);
} finally {
  await app.close();
}
