import { existsSync } from 'node:fs';
import { open, readFile } from 'node:fs/promises';
import path from 'node:path';

export type DoctorStatus = 'pass' | 'warn' | 'fail';

export interface DoctorCheckResult {
  name: string;
  status: DoctorStatus;
  detail: string;
  fix?: string;
}

const HEX_MASTER_KEY_RE = /^[0-9a-fA-F]{64}$/;
const GROUP_OTHER_PERM_MASK = 0o077;

export function parseEnvKeys(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    map.set(trimmed.slice(0, eq).trim(), stripSurroundingQuotes(trimmed.slice(eq + 1)));
  }
  return map;
}

function findEnvIssues(
  required: ReadonlyMap<string, string>,
  actual: ReadonlyMap<string, string>,
): { missing: string[]; placeholders: string[] } {
  const missing: string[] = [];
  const placeholders: string[] = [];
  for (const key of required.keys()) {
    const val = actual.get(key);
    if (!val) missing.push(key);
    else if (val.startsWith('change-me-')) placeholders.push(key);
  }
  return { missing, placeholders };
}

function envResult(status: DoctorStatus, detail: string, fix?: string): DoctorCheckResult {
  return { name: 'env-file', status, detail, ...(fix ? { fix } : {}) };
}

export async function checkEnvFile(repoRoot: string): Promise<DoctorCheckResult> {
  const envPath = path.join(repoRoot, '.env');
  const examplePath = path.join(repoRoot, '.env.example');
  if (!existsSync(envPath)) {
    return envResult(
      'warn',
      '.env file not created yet (required for Docker Compose)',
      'Run: cp .env.example .env and replace all change-me-* values',
    );
  }
  if (!existsSync(examplePath)) {
    return envResult(
      'fail',
      '.env.example template missing; cannot validate required keys',
      'Restore .env.example at repository root',
    );
  }
  const required = parseEnvKeys(await readFile(examplePath, 'utf8'));
  const actual = parseEnvKeys(await readFile(envPath, 'utf8'));
  const { missing, placeholders } = findEnvIssues(required, actual);
  if (missing.length > 0 || placeholders.length > 0) {
    return envResult(
      'fail',
      `Missing keys: [${missing.join(', ')}]; placeholder values: [${placeholders.join(', ')}]`,
      'Update .env with unique strong passwords for every required variable',
    );
  }
  return envResult('pass', `.env defines all ${required.size} required keys`);
}

function failMasterKey(detail: string, fix: string): DoctorCheckResult {
  return { name: 'master-key', status: 'fail', detail, fix };
}

const REGEN_MASTER_KEY_FIX =
  'Run: openssl rand -hex 32 > secrets/master_key.hex && chmod 600 secrets/master_key.hex';

function masterKeyOpenErrorResult(err: unknown): DoctorCheckResult {
  if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
    return {
      name: 'master-key',
      status: 'warn',
      detail: 'secrets/master_key.hex not created yet (required for Docker Compose)',
      fix: 'Run: mkdir -p secrets && openssl rand -hex 32 > secrets/master_key.hex && chmod 600 secrets/master_key.hex',
    };
  }
  return failMasterKey(
    'secrets/master_key.hex is not a readable regular file',
    REGEN_MASTER_KEY_FIX,
  );
}

async function readMasterKeyDescriptor(
  keyPath: string,
): Promise<{ ok: true; mode: number; content: string } | { ok: false; result: DoctorCheckResult }> {
  let keyFile: Awaited<ReturnType<typeof open>>;
  try {
    keyFile = await open(keyPath, 'r');
  } catch (err) {
    return { ok: false, result: masterKeyOpenErrorResult(err) };
  }
  try {
    const stats = await keyFile.stat();
    if (!stats.isFile()) {
      return {
        ok: false,
        result: failMasterKey('secrets/master_key.hex is not a regular file', REGEN_MASTER_KEY_FIX),
      };
    }
    return { ok: true, mode: stats.mode, content: (await keyFile.readFile('utf8')).trim() };
  } finally {
    await keyFile.close();
  }
}

export async function checkMasterKey(repoRoot: string): Promise<DoctorCheckResult> {
  const loaded = await readMasterKeyDescriptor(path.join(repoRoot, 'secrets', 'master_key.hex'));
  if (!loaded.ok) return loaded.result;
  if (!HEX_MASTER_KEY_RE.test(loaded.content)) {
    return failMasterKey(
      'secrets/master_key.hex is not a valid 64-character hex KEK',
      REGEN_MASTER_KEY_FIX,
    );
  }
  if ((loaded.mode & GROUP_OTHER_PERM_MASK) !== 0) {
    return failMasterKey(
      'secrets/master_key.hex has overly permissive file mode',
      'Run: chmod 600 secrets/master_key.hex',
    );
  }
  return {
    name: 'master-key',
    status: 'pass',
    detail: 'secrets/master_key.hex valid (32 bytes, mode 0600)',
  };
}

function stripSurroundingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}
