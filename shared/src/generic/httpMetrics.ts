import { Counter, Histogram, Registry } from '@prometheus-io/client';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const MS_PER_SECOND = 1000;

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

/** Request counters in one registry, so the app that counts requests and the app that serves them can differ. */
export interface PrometheusMetrics {
  registry: Registry;
  onResponse: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
}

export function createPrometheusMetrics(
  service: string,
  prefix: string,
  registerExtra?: (registry: Registry) => void,
): PrometheusMetrics {
  const { registry, httpRequestsTotal, httpDurationSec } = createHttpMetrics(prefix);
  registerExtra?.(registry);
  const onResponse = async (req: FastifyRequest, reply: FastifyReply) => {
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
  };
  return { registry, onResponse };
}

export function attachRequestCounting(app: FastifyInstance, metrics: PrometheusMetrics): void {
  app.addHook('onResponse', metrics.onResponse);
}

export function attachMetricsRoute(app: FastifyInstance, metrics: PrometheusMetrics): void {
  app.get('/metrics', { schema: { hide: true } }, async (_req, reply) => {
    reply.type(metrics.registry.contentType);
    return metrics.registry.metrics();
  });
}
