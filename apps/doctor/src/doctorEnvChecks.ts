import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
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

function parseEnvKeys(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
  }
  return map;
}

export async function checkEnvFile(repoRoot: string): Promise<DoctorCheckResult> {
  const envPath = path.join(repoRoot, '.env');
  const examplePath = path.join(repoRoot, '.env.example');
  if (!existsSync(envPath)) {
    return {
      name: 'env-file',
      status: 'warn',
      detail: '.env file not created yet (required for Docker Compose)',
      fix: 'Run: cp .env.example .env and replace all change-me-* values',
    };
  }
  const required = parseEnvKeys(await readFile(examplePath, 'utf8'));
  const actual = parseEnvKeys(await readFile(envPath, 'utf8'));
  const missing: string[] = [];
  const placeholders: string[] = [];
  for (const key of required.keys()) {
    const val = actual.get(key);
    if (!val) missing.push(key);
    else if (val.startsWith('change-me-')) placeholders.push(key);
  }
  if (missing.length > 0 || placeholders.length > 0) {
    return {
      name: 'env-file',
      status: 'fail',
      detail: `Missing keys: [${missing.join(', ')}]; placeholder values: [${placeholders.join(', ')}]`,
      fix: 'Update .env with unique strong passwords for every required variable',
    };
  }
  return {
    name: 'env-file',
    status: 'pass',
    detail: `.env defines all ${required.size} required keys`,
  };
}

export async function checkMasterKey(repoRoot: string): Promise<DoctorCheckResult> {
  const keyPath = path.join(repoRoot, 'secrets', 'master_key.hex');
  if (!existsSync(keyPath)) {
    return {
      name: 'master-key',
      status: 'warn',
      detail: 'secrets/master_key.hex not created yet (required for Docker Compose)',
      fix: 'Run: mkdir -p secrets && openssl rand -hex 32 > secrets/master_key.hex && chmod 600 secrets/master_key.hex',
    };
  }
  const content = (await readFile(keyPath, 'utf8')).trim();
  if (!HEX_MASTER_KEY_RE.test(content)) {
    return {
      name: 'master-key',
      status: 'fail',
      detail: 'secrets/master_key.hex is not a valid 64-character hex KEK',
      fix: 'Regenerate with: openssl rand -hex 32 > secrets/master_key.hex && chmod 600 secrets/master_key.hex',
    };
  }
  const info = await stat(keyPath);
  if ((info.mode & GROUP_OTHER_PERM_MASK) !== 0) {
    return {
      name: 'master-key',
      status: 'fail',
      detail: 'secrets/master_key.hex has overly permissive file mode',
      fix: 'Run: chmod 600 secrets/master_key.hex',
    };
  }
  return {
    name: 'master-key',
    status: 'pass',
    detail: 'secrets/master_key.hex valid (32 bytes, mode 0600)',
  };
}
