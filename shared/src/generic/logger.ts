import { randomBytes } from 'node:crypto';
import pino, { type DestinationStream, type Logger, type LoggerOptions } from 'pino';
import { redactSecrets, type SecretPattern } from './scrub.js';

export const LOG_SCHEMA_VERSION = 1;

const RUN_ID_RANDOM_BYTES = 4;
// WHY: pino names these two levels outside the shared debug/info/warn/error/critical vocabulary.
const LEVEL_LABELS: Readonly<Record<string, string>> = { fatal: 'critical', trace: 'debug' };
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
  /** Run ID written on every line. The entry point passes `RUN_ID`; unset mints one per process. */
  runId?: string | undefined;
  /** Optional domain-specific secret patterns applied to logged error messages. */
  extraPatterns?: readonly SecretPattern[] | undefined;
}

/**
 * Strips query strings from HTTP(S) URLs so API keys or OAuth codes in URLs never reach logs.
 */
export function stripUrlQueryStrings(value: string): string {
  return value.replaceAll(URL_QUERY_RE, '$1');
}

/**
 * Returns `inheritedRunId` when set; otherwise mints a sortable correlation ID
 * (`run-YYYYMMDDTHHMMSSZ-<8hex>`) for background ticks and CLI runs.
 */
export function newRunId(inheritedRunId?: string, now = new Date()): string {
  const inherited = inheritedRunId?.trim();
  if (inherited) return inherited;
  const stamp = now
    .toISOString()
    .replaceAll('-', '')
    .replaceAll(':', '')
    .replace(/\.\d{3}Z$/, 'Z');
  return `run-${stamp}-${randomBytes(RUN_ID_RANDOM_BYTES).toString('hex')}`;
}

interface SanitizedError {
  type: string;
  message: string;
  code?: string;
}

let cachedProcessRunId: string | undefined;

/** One run ID per process, so every line has one even outside a tick or a CLI run. */
function processRunId(): string {
  cachedProcessRunId ??= newRunId();
  return cachedProcessRunId;
}

function runIdFor(options: CreateLoggerOptions | undefined): () => string {
  const trimmed = options?.runId?.trim();
  if (trimmed) return () => trimmed;
  return processRunId;
}

function serializeSanitizedError(
  err: unknown,
  extraPatterns: readonly SecretPattern[],
): SanitizedError {
  const sanitize = (text: string) => redactSecrets(stripUrlQueryStrings(text), { extraPatterns });
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    return {
      type: err.name,
      message: sanitize(err.message),
      ...(typeof code === 'string' ? { code } : {}),
    };
  }
  return { type: typeof err, message: sanitize(String(err)) };
}

function normalizeLogFields(
  obj: Record<string, unknown>,
  extraPatterns: readonly SecretPattern[],
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...obj };
  if (typeof out['event'] !== 'string' || out['event'].trim() === '') {
    out['event'] = 'app.log';
  }
  if (out['err'] !== undefined) {
    const sanitized = serializeSanitizedError(out['err'], extraPatterns);
    if (typeof out['err_type'] !== 'string') out['err_type'] = sanitized.type;
    if (typeof out['err_msg'] !== 'string') out['err_msg'] = sanitized.message;
  }
  return out;
}

/**
 * Builds canonical structured JSON Pino options (`schema_version`, ISO-8601 `ts`, string `level`,
 * `service`, guaranteed `event`, `err_type`, and automatic secret + URL-query redaction).
 */
export function buildPinoOptions(service: string, options?: CreateLoggerOptions): LoggerOptions {
  const extraPatterns = options?.extraPatterns ?? [];
  const runId = runIdFor(options);
  return {
    level: options?.level ?? 'info',
    enabled: options?.enabled ?? true,
    base: { schema_version: LOG_SCHEMA_VERSION, service, ...options?.base },
    // WHY: a run_id on the logged object wins over this one, so the key is never written twice.
    mixin: () => ({ run_id: runId() }),
    timestamp: () => `,"ts":"${new Date().toISOString()}"`,
    formatters: {
      level: (label) => ({ level: LEVEL_LABELS[label] ?? label }),
      log: (obj) => normalizeLogFields(obj, extraPatterns),
    },
    serializers: {
      err: (err: unknown) => serializeSanitizedError(err, extraPatterns),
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
