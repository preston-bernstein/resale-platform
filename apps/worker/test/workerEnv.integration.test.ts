import { describe, expect, it } from 'vitest';
import { parseEnv } from '#generic/env.js';
import { buildAutomationSettings, workerEnvSchema } from '../src/workerEnv.js';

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

describe('worker env: sidecar automation', () => {
  it('turns automation off when no sidecar URL is set', () => {
    expect(buildAutomationSettings(parseEnv(workerEnvSchema, { ...BASE }))).toBeUndefined();
  });

  it('defaults to dry run and the standard profile root', () => {
    const env = parseEnv(workerEnvSchema, {
      ...BASE,
      STEALTH_SIDECAR_URL: 'http://sidecar.test:8100',
    });
    expect(buildAutomationSettings(env)).toEqual({
      sidecar: { baseUrl: 'http://sidecar.test:8100', token: undefined },
      dryRun: true,
      profileRoot: '/data/profiles',
    });
  });

  it('only leaves dry run when AUTOMATION_DRY_RUN is exactly false', () => {
    const live = parseEnv(workerEnvSchema, {
      ...BASE,
      STEALTH_SIDECAR_URL: 'http://sidecar.test:8100',
      STEALTH_SIDECAR_TOKEN: 'tok',
      AUTOMATION_DRY_RUN: 'false',
    });
    expect(buildAutomationSettings(live)).toMatchObject({
      dryRun: false,
      sidecar: { token: 'tok' },
    });
    expect(() => parseEnv(workerEnvSchema, { ...BASE, AUTOMATION_DRY_RUN: 'no' })).toThrow(
      /AUTOMATION_DRY_RUN/,
    );
  });
});
