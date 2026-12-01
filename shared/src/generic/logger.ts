import pino, { type Logger, type LoggerOptions } from 'pino';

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
  'secret',
  'token',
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
  '*.secret',
  '*.token',
  '*.verification_secret',
];

export function buildPinoOptions(
  service: string,
  options?: { level?: string; enabled?: boolean; pretty?: boolean },
): LoggerOptions {
  return {
    level: options?.level ?? 'info',
    enabled: options?.enabled ?? true,
    base: { service },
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
 * Creates a Pino structured JSON logger with automatic secret redaction
 * (and optional `pino-pretty` transport during local development).
 */
export function createLogger(
  service: string,
  options?: { level?: string; enabled?: boolean; pretty?: boolean },
): Logger {
  return pino(buildPinoOptions(service, options));
}
