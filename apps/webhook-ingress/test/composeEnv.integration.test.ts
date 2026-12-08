import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { webhookEnvSchema } from '../src/webhookHttp.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const EBAY_VARS = ['EBAY_NOTIFICATION_API_BASE', 'EBAY_NOTIFICATION_ACCESS_TOKEN'] as const;

function serviceBlock(compose: string, name: string): string {
  const match = new RegExp(`^  ${name}:\\n((?:    .*\\n|\\n)+)`, 'm').exec(compose);
  if (!match?.[1]) throw new Error(`service ${name} not found in docker-compose.yml`);
  return match[1];
}

describe('webhook-ingress compose wiring', () => {
  const compose = readFileSync(path.join(REPO_ROOT, 'docker-compose.yml'), 'utf8');
  const envExample = readFileSync(path.join(REPO_ROOT, '.env.example'), 'utf8');

  it.each(EBAY_VARS)('passes %s as an optional variable and documents it', (name) => {
    expect(Object.keys(webhookEnvSchema.shape)).toContain(name);
    expect(serviceBlock(compose, 'webhook-ingress')).toContain(`${name}: \${${name}:-}`);
    expect(envExample).toMatch(new RegExp(`^#?\\s*${name}=`, 'm'));
  });
});
