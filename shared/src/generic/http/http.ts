import helmet from '@fastify/helmet';
import rateLimit, { type RateLimitPluginOptions } from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import swagger from '@fastify/swagger';
import type { Registry } from '@prometheus-io/client';
import closeWithGrace from 'close-with-grace';
import Fastify, { type FastifyInstance, LogController } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { DestinationStream } from 'pino';
import { HTTP_STATUS } from '../errors.js';
import type { SecretPattern } from '../logging/scrub.js';
import {
  attachMetricsRoute,
  attachRequestCounting,
  createPrometheusMetrics,
  type PrometheusMetrics,
} from './httpMetrics.js';
import {
  attachCanonicalRequestLogging,
  attachErrorHandler,
  attachProbeEndpoints,
  buildPinoConfig,
} from './httpPlugins.js';

export { createPrometheusMetrics, HTTP_STATUS, type PrometheusMetrics };

const DEFAULT_SHUTDOWN_DELAY_MS = 10_000;

export interface ServiceAppOptions {
  service: string;
  bodyLimitBytes: number;
  logLevel?: string | undefined;
  loggerEnabled?: boolean | undefined;
  prettyLogs?: boolean | undefined;
  /** Optional custom Pino destination stream for logs (e.g., OTel/file/test sink). */
  logDestination?: DestinationStream | undefined;
  /** Run ID for this process's log lines, read from `RUN_ID` by the entry point. */
  runId?: string | undefined;
  /** Optional domain-specific secret patterns applied to logged error messages. */
  logSecretPatterns?: readonly SecretPattern[] | undefined;
  trustProxy?: boolean | string | string[];
  /** Optional URL redactor for canonical request logs (e.g., masking secret webhook path tokens). */
  redactRequestUrl?: (url: string) => string;
  rateLimit?: RateLimitPluginOptions;
  /** Exposes Prometheus `/metrics` (via `@prometheus-io/client`). Defaults to `false` for public ingress safety. */
  enableMetrics?: boolean;
  /** Metric name prefix (defaults to `'service'`). */
  metricsPrefix?: string;
  /** Optional callback to register domain-specific Prometheus collectors on the shared `/metrics` registry. */
  registerMetrics?: ((registry: Registry) => void) | undefined;
  /** Counts this app's requests into a shared registry without serving `/metrics` on it (public ingress). */
  countRequestsInto?: PrometheusMetrics | undefined;
  /** Serves `/metrics` for a registry that another app fills, so scraping stays off the public port. */
  serveMetricsFrom?: PrometheusMetrics;
  /** Exposes auto-generated OpenAPI 3.1 JSON at `/openapi.json` (via `@fastify/swagger` + Zod). */
  enableOpenApi?: boolean;
  /** OpenAPI document title (defaults to `options.service`). */
  openApiTitle?: string;
  /** OpenAPI document description. */
  openApiDescription?: string;
  /** OpenAPI contact metadata. */
  openApiContact?: { name: string; url?: string; email?: string };
  /** OpenAPI top-level tag definitions. */
  openApiTags?: { name: string; description?: string }[];
  /** Optional dependency readiness probe powering `GET /readyz` (`200` healthy / `503` degraded). */
  readinessCheck?: () => Promise<void>;
}

export type TypedFastifyInstance = ReturnType<FastifyInstance['withTypeProvider']>;

/**
 * Builds a standardized Fastify HTTP service with canonical JSON Pino logging, W3C `traceparent`
 * & `x-request-id` tracing, Helmet, Sensible, Zod validation, DomainError mapping, `/healthz`, & `/readyz`.
 */
export async function createServiceApp(options: ServiceAppOptions) {
  const app = Fastify({
    bodyLimit: options.bodyLimitBytes,
    trustProxy: options.trustProxy ?? false,
    requestIdHeader: 'x-request-id',
    logController: new LogController({
      requestIdLogLabel: 'request_id',
      disableRequestLogging: true,
    }),
    logger: buildPinoConfig(options),
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  attachCanonicalRequestLogging(app, options.redactRequestUrl);
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(sensible);
  if (options.rateLimit) await app.register(rateLimit, options.rateLimit);
  if (options.enableOpenApi) await registerOpenApiDocs(app, options);
  attachMetrics(app, options);
  attachErrorHandler(app);
  attachProbeEndpoints(app, options.service, options.readinessCheck);
  return app.withTypeProvider<ZodTypeProvider>();
}

export function registerGracefulShutdown(
  onShutdown: (signal?: string, err?: Error) => Promise<void>,
  delayMs = DEFAULT_SHUTDOWN_DELAY_MS,
) {
  return closeWithGrace({ delay: delayMs }, async ({ signal, err }) => {
    await onShutdown(signal, err);
  });
}

async function registerOpenApiDocs(
  app: FastifyInstance,
  options: ServiceAppOptions,
): Promise<void> {
  await app.register(swagger, {
    openapi: {
      info: {
        title: options.openApiTitle ?? options.service,
        version: '1.0.0',
        ...(options.openApiDescription ? { description: options.openApiDescription } : {}),
        ...(options.openApiContact ? { contact: options.openApiContact } : {}),
      },
      ...(options.openApiTags ? { tags: options.openApiTags } : {}),
    },
    transform: jsonSchemaTransform,
  });
  app.get('/openapi.json', { schema: { hide: true } }, () => app.swagger());
}

function attachMetrics(app: FastifyInstance, options: ServiceAppOptions): void {
  if (options.enableMetrics) {
    const metrics = createPrometheusMetrics(
      options.service,
      options.metricsPrefix ?? 'service',
      options.registerMetrics,
    );
    attachRequestCounting(app, metrics);
    attachMetricsRoute(app, metrics);
  }
  if (options.countRequestsInto) attachRequestCounting(app, options.countRequestsInto);
  if (options.serveMetricsFrom) attachMetricsRoute(app, options.serveMetricsFrom);
}
