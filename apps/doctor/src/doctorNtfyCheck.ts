import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { type DoctorCheckResult, parseEnvKeys } from './doctorEnvChecks.js';

function isLocalNtfyHost(hostname: string): boolean {
  return hostname === 'ntfy' || hostname === 'localhost' || hostname === '127.0.0.1';
}

function validateNtfyEnvMap(env: ReadonlyMap<string, string>): DoctorCheckResult {
  const rawUrl = env.get('NTFY_URL') ?? 'http://ntfy:80';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      name: 'ntfy-config',
      status: 'fail',
      detail: `NTFY_URL is not a valid URL: "${rawUrl}"`,
      fix: 'Set NTFY_URL in .env to your homelab ntfy URL (e.g. https://ntfy.your-tailnet)',
    };
  }
  if (!isLocalNtfyHost(parsed.hostname) && !env.get('NTFY_TOKEN')) {
    return {
      name: 'ntfy-config',
      status: 'warn',
      detail: `External NTFY_URL (${parsed.origin}) configured without NTFY_TOKEN`,
      fix: 'Set NTFY_TOKEN=tk_... in .env if your external ntfy server requires authentication',
    };
  }
  return {
    name: 'ntfy-config',
    status: 'pass',
    detail: `ntfy target configured (${parsed.origin}, topic: ${env.get('NTFY_TOPIC') ?? 'resale-alerts'})`,
  };
}

export async function checkNtfyEnv(repoRoot: string): Promise<DoctorCheckResult> {
  const envPath = path.join(repoRoot, '.env');
  if (!existsSync(envPath)) {
    return {
      name: 'ntfy-config',
      status: 'warn',
      detail: 'Skipped ntfy URL check (.env not created yet)',
    };
  }
  return validateNtfyEnvMap(parseEnvKeys(await readFile(envPath, 'utf8')));
}
