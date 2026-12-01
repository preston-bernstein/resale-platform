import { Counter, Histogram, Registry } from '@prometheus-io/client';
import type { FastifyInstance } from 'fastify';
import { HTTP_STATUS } from './errors.js';
import { buildPinoOptions } from './logger.js';

export { attachErrorHandler } from './httpErrorHandler.js';

const MS_PER_SECOND = 1000;

export function buildPinoConfig(options: {
  service: string;
  loggerEnabled?: boolean;
  logLevel?: string;
  prettyLogs?: boolean;
  redactRequestUrl?: (url: string) => string;
}) {
  if (options.loggerEnabled === false) return false as const;
  const redactUrl = options.redactRequestUrl;
  const base = buildPinoOptions(options.service, {
    level: options.logLevel,
    pretty: options.prettyLogs,
  });
  if (!redactUrl) return base;
  return {
    ...base,
    serializers: {
      req: (req: { method?: string; url?: string; hostname?: string; ip?: string }) => ({
        method: req.method,
        url: req.url ? redactUrl(req.url) : req.url,
        hostname: req.hostname,
        remoteAddress: req.ip,
      }),
    },
  };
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
): void {
  const { registry, httpRequestsTotal, httpDurationSec } = createHttpMetrics(prefix);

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
    async (_req, reply) => {
      if (!readinessCheck) return { ok: true, ready: true, service };
      try {
        await readinessCheck();
        return { ok: true, ready: true, service };
      } catch {
        return reply.code(HTTP_STATUS.SERVICE_UNAVAILABLE).send({
          ok: false,
          ready: false,
          service,
        });
      }
    },
  );
}
