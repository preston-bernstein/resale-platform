import { randomBytes } from 'node:crypto';
import pino, { type DestinationStream, type Logger, type LoggerOptions } from 'pino';
import { redactSecrets } from './scrub.js';

export const LOG_SCHEMA_VERSION = 1;

const RUN_ID_RANDOM_BYTES = 4;
const URL_QUERY_RE = /(https?:\/\/[^\s"'<>?#]+)\?[^\s"'<>#]+/gi;

export const LOGGER_REDACT_PATHS: string[] = [
  'req.headers.authorization',
  'req.headers["x-api-key"]',
  'req.headers["x-internal-proxy-secret"]',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'accessToken',
  'refreshToken',
  'access_token',
  'refresh_token',
  'clientSecret',
  'client_secret',
  'apiKey',
  'api_key',
  'password',
  'passwd',
  'secret',
  'token',
  'session',
  'verification_secret',
  '*.accessToken',
  '*.refreshToken',
  '*.access_token',
  '*.refresh_token',
  '*.clientSecret',
  '*.client_secret',
  '*.apiKey',
  '*.api_key',
  '*.password',
  '*.passwd',
  '*.secret',
  '*.token',
  '*.session',
  '*.verification_secret',
];

export interface CreateLoggerOptions {
  level?: string | undefined;
  enabled?: boolean;
  pretty?: boolean | undefined;
  /** Optional extra static fields merged into `base` alongside `schema_version` and `service`. */
  base?: Record<string, unknown>;
  /** Optional custom Pino destination stream (e.g., OTel/file/in-memory sink). */
  destination?: DestinationStream;
}

/**
 * Strips query strings from HTTP(S) URLs so API keys or OAuth codes in URLs never reach logs.
 */
export function stripUrlQueryStrings(value: string): string {
  return value.replaceAll(URL_QUERY_RE, '$1');
}

/**
 * Returns `envRunId` (or `$RUN_ID`) when set; otherwise mints a sortable correlation ID
 * (`run-YYYYMMDDTHHMMSSZ-<8hex>`) for background ticks and CLI runs.
 */
export function newRunId(envRunId?: string, now = new Date()): string {
  const inherited = (envRunId ?? process.env['RUN_ID'])?.trim();
  if (inherited) return inherited;
  const stamp = now
    .toISOString()
    .replaceAll('-', '')
    .replaceAll(':', '')
    .replace(/\.\d{3}Z$/, 'Z');
  return `run-${stamp}-${randomBytes(RUN_ID_RANDOM_BYTES).toString('hex')}`;
}

function serializeSanitizedError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return {
      type: err.name,
      message: redactSecrets(stripUrlQueryStrings(err.message)),
      ...(typeof code === 'string' ? { code } : {}),
    };
  }
  return { type: typeof err, message: redactSecrets(stripUrlQueryStrings(String(err))) };
}

function normalizeLogFields(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...obj };
  if (typeof out['event'] !== 'string' || out['event'].trim() === '') {
    out['event'] = 'app.log';
  }
  if (out['err'] !== undefined && typeof out['err_type'] !== 'string') {
    const err = out['err'];
    out['err_type'] = err instanceof Error ? err.name : typeof err;
  }
  return out;
}

/**
 * Builds canonical structured JSON Pino options (`schema_version`, ISO-8601 `ts`, string `level`,
 * `service`, guaranteed `event`, `err_type`, and automatic secret + URL-query redaction).
 */
export function buildPinoOptions(service: string, options?: CreateLoggerOptions): LoggerOptions {
  return {
    level: options?.level ?? 'info',
    enabled: options?.enabled ?? true,
    base: { schema_version: LOG_SCHEMA_VERSION, service, ...options?.base },
    timestamp: () => `,"ts":"${new Date().toISOString()}"`,
    formatters: {
      level: (label) => ({ level: label }),
      log: normalizeLogFields,
    },
    serializers: {
      err: serializeSanitizedError,
    },
    redact: {
      paths: LOGGER_REDACT_PATHS,
      censor: '[REDACTED]',
    },
    ...(options?.pretty
      ? {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:standard' },
          },
        }
      : {}),
  };
}

/**
 * Creates a canonical structured JSON logger with automatic secret redaction,
 * compatible with Loki/Alloy, OpenTelemetry, Datadog, Vector, and local `pino-pretty`.
 */
export function createLogger(service: string, options?: CreateLoggerOptions): Logger {
  const pinoOpts = buildPinoOptions(service, options);
  return options?.destination ? pino(pinoOpts, options.destination) : pino(pinoOpts);
}
