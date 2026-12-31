import { z } from 'zod';
import type { AutomationSettings } from '#channels';
import { optionalEnv } from '#generic/env.js';

const DEFAULT_OPERATOR_PORT = 8081;
const DEFAULT_WORKER_POLL_MS = 15_000;
const MIN_ACTION_SECRET_LEN = 16;

/**
 * Worker process environment. In production the Operator API must have a proxy secret, so a
 * missing `OPERATOR_API_SECRET` fails at startup instead of silently skipping the check.
 */
export const workerEnvSchema = z
  .object({
    NODE_ENV: z.string().optional(),
    DATABASE_URL: z.string().trim().min(1),
    DISPATCHER_DATABASE_URL: z.string().trim().min(1),
    NTFY_URL: z.string().url().default('http://ntfy:80'),
    NTFY_TOPIC: z.string().trim().min(1).default('resale-alerts'),
    NTFY_TOKEN: optionalEnv(z.string().trim().min(1)),
    NTFY_ACTION_SECRET: optionalEnv(z.string().trim().min(MIN_ACTION_SECRET_LEN)),
    APP_PUBLIC_URL: optionalEnv(z.string().url()),
    MEDIA_ROOT: z.string().trim().min(1).default('/data/media'),
    MASTER_KEY_FILE: optionalEnv(z.string().trim().min(1)),
    OPERATOR_API_SECRET: optionalEnv(z.string().trim().min(1)),
    STEALTH_SIDECAR_URL: optionalEnv(z.string().url()),
    STEALTH_SIDECAR_TOKEN: optionalEnv(z.string().trim().min(1)),
    STEALTH_PROFILE_ROOT: z.string().trim().min(1).default('/data/profiles'),
    AUTOMATION_DRY_RUN: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    HOST: z.string().default('127.0.0.1'),
    OPERATOR_PORT: z.coerce.number().int().positive().default(DEFAULT_OPERATOR_PORT),
    WORKER_POLL_MS: z.coerce.number().int().positive().default(DEFAULT_WORKER_POLL_MS),
    LOG_LEVEL: z.string().default('info'),
    LOG_PRETTY: z.string().optional(),
    RUN_ID: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && !env.OPERATOR_API_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['OPERATOR_API_SECRET'],
        message: 'is required when NODE_ENV=production',
      });
    }
  });

type WorkerEnv = z.infer<typeof workerEnvSchema>;

/**
 * Sidecar automation settings, or `undefined` when no sidecar URL is set. Dry run defaults to
 * on: a run only submits when `AUTOMATION_DRY_RUN=false` is set on purpose.
 */
export function buildAutomationSettings(env: WorkerEnv): AutomationSettings | undefined {
  if (!env.STEALTH_SIDECAR_URL) return undefined;
  return {
    sidecar: { baseUrl: env.STEALTH_SIDECAR_URL, token: env.STEALTH_SIDECAR_TOKEN },
    dryRun: env.AUTOMATION_DRY_RUN,
    profileRoot: env.STEALTH_PROFILE_ROOT,
  };
}
