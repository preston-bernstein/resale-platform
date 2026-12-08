import { describe, expect, it } from 'vitest';
import { parseEnv } from '#generic/env.js';
import { workerEnvSchema } from '../src/workerEnv.js';

const BASE = {
  DATABASE_URL: 'postgres://app@localhost/resale',
  DISPATCHER_DATABASE_URL: 'postgres://disp@localhost/resale',
};

describe('worker env: operator proxy secret', () => {
  it('rejects production startup when OPERATOR_API_SECRET is empty or missing', () => {
    expect(() => parseEnv(workerEnvSchema, { ...BASE, NODE_ENV: 'production' })).toThrow(
      /OPERATOR_API_SECRET/,
    );
    expect(() =>
      parseEnv(workerEnvSchema, { ...BASE, NODE_ENV: 'production', OPERATOR_API_SECRET: '  ' }),
    ).toThrow(/OPERATOR_API_SECRET/);
  });

  it('accepts production startup when the secret is set', () => {
    const env = parseEnv(workerEnvSchema, {
      ...BASE,
      NODE_ENV: 'production',
      OPERATOR_API_SECRET: 's3cret-value',
    });
    expect(env.OPERATOR_API_SECRET).toBe('s3cret-value');
  });

  it('still allows a missing secret outside production', () => {
    expect(() => parseEnv(workerEnvSchema, { ...BASE, NODE_ENV: 'development' })).not.toThrow();
    expect(() => parseEnv(workerEnvSchema, { ...BASE })).not.toThrow();
  });
});
