import { Counter, Histogram, Registry } from '@prometheus-io/client';
import type { FastifyInstance } from 'fastify';
import type { DestinationStream } from 'pino';
import { HTTP_STATUS } from './errors.js';
import { buildPinoOptions } from './logger.js';

export { attachErrorHandler } from './httpErrorHandler.js';

const MS_PER_SECOND = 1000;
const W3C_TRACE_ID_HEX_LEN = 32;
const W3C_PARENT_ID_HEX_LEN = 16;
const TRACEPARENT_RE = /^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/;
const ZERO_TRACE_ID = '0'.repeat(W3C_TRACE_ID_HEX_LEN);
const ZERO_PARENT_ID = '0'.repeat(W3C_PARENT_ID_HEX_LEN);
const SILENT_PROBE_ROUTES: ReadonlySet<string> = new Set(['/healthz', '/readyz']);

function extractW3cTraceId(header: unknown): string | undefined {
  if (typeof header !== 'string') return undefined;
  const match = TRACEPARENT_RE.exec(header.trim());
  if (!match) return undefined;
  const [, traceId, parentId] = match;
  if (!traceId || traceId === ZERO_TRACE_ID || parentId === ZERO_PARENT_ID) return undefined;
  return traceId;
}

export function buildPinoConfig(options: {
  service: string;
  loggerEnabled?: boolean;
  logLevel?: string;
  prettyLogs?: boolean;
  logDestination?: DestinationStream;
}) {
  if (options.loggerEnabled === false) return false as const;
  const base = buildPinoOptions(options.service, {
    level: options.logLevel,
    pretty: options.prettyLogs,
  });
  return options.logDestination ? { ...base, stream: options.logDestination } : base;
}

function emitAccessLog(
  log: {
    info: (o: object, m: string) => void;
    warn: (o: object, m: string) => void;
    error: (o: object, m: string) => void;
  },
  statusCode: number,
  payload: Record<string, unknown>,
): void {
  if (statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    log.error(payload, 'http request failed');
  } else if (statusCode >= HTTP_STATUS.BAD_REQUEST) {
    log.warn(payload, 'http request rejected');
  } else {
    log.info(payload, 'http request completed');
  }
}

export function attachCanonicalRequestLogging(
  app: FastifyInstance,
  redactRequestUrl?: (url: string) => string,
): void {
  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('x-request-id', req.id);
    const traceparent = req.headers['traceparent'];
    if (extractW3cTraceId(traceparent) && typeof traceparent === 'string') {
      reply.header('traceparent', traceparent.trim());
    }
    return payload;
  });

  app.addHook('onResponse', async (req, reply) => {
    const route = req.routeOptions.url ?? '__unmatched__';
    if (SILENT_PROBE_ROUTES.has(route) && reply.statusCode < HTTP_STATUS.BAD_REQUEST) return;
    const rawUrl = req.url.split('?')[0] ?? req.url;
    const traceId = extractW3cTraceId(req.headers['traceparent']);
    emitAccessLog(req.log, reply.statusCode, {
      event: 'http.request.completed',
      method: req.method,
      route,
      url: redactRequestUrl ? redactRequestUrl(rawUrl) : rawUrl,
      status_code: reply.statusCode,
      duration_ms: Math.round(reply.elapsedTime),
      ...(traceId ? { trace_id: traceId } : {}),
    });
  });
}

function createHttpMetrics(prefix: string) {
  const registry = new Registry();
  const httpRequestsTotal = new Counter({
    name: `${prefix}_http_requests_total`,
    help: 'Total HTTP requests served',
    labelNames: ['service', 'method', 'route', 'status_code'] as const,
    registers: [registry],
  });
  const httpDurationSec = new Histogram({
    name: `${prefix}_http_request_duration_seconds`,
    help: 'HTTP request duration in seconds',
    labelNames: ['service', 'method', 'route'] as const,
    registers: [registry],
  });
  return { registry, httpRequestsTotal, httpDurationSec };
}

export function attachPrometheusMetrics(
  app: FastifyInstance,
  service: string,
  prefix: string,
  registerExtra?: (registry: Registry) => void,
): void {
  const { registry, httpRequestsTotal, httpDurationSec } = createHttpMetrics(prefix);
  registerExtra?.(registry);

  app.addHook('onResponse', async (req, reply) => {
    const route = req.routeOptions.url ?? '__unmatched__';
    httpRequestsTotal.inc({
      service,
      method: req.method,
      route,
      status_code: String(reply.statusCode),
    });
    httpDurationSec.observe(
      { service, method: req.method, route },
      reply.elapsedTime / MS_PER_SECOND,
    );
  });

  app.get('/metrics', { schema: { hide: true } }, async (_req, reply) => {
    reply.type(registry.contentType);
    return registry.metrics();
  });
}

export function attachProbeEndpoints(
  app: FastifyInstance,
  service: string,
  readinessCheck?: () => Promise<void>,
): void {
  app.get('/healthz', { config: { rateLimit: false }, schema: { hide: true } }, async () => ({
    ok: true,
    service,
  }));
  app.get(
    '/readyz',
    { config: { rateLimit: false }, schema: { hide: true } },
    async (req, reply) => {
      if (!readinessCheck) return { ok: true, ready: true, service };
      try {
        await readinessCheck();
        return { ok: true, ready: true, service };
      } catch (err) {
        req.log.warn({ event: 'probe.readyz.failed', err }, 'readiness check failed');
        return reply.code(HTTP_STATUS.SERVICE_UNAVAILABLE).send({
          ok: false,
          ready: false,
          service,
        });
      }
    },
  );
}
