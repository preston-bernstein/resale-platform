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
import { HTTP_STATUS } from './errors.js';
import {
  attachCanonicalRequestLogging,
  attachErrorHandler,
  attachProbeEndpoints,
  attachPrometheusMetrics,
  buildPinoConfig,
} from './httpPlugins.js';

export { HTTP_STATUS };

const DEFAULT_SHUTDOWN_DELAY_MS = 10_000;

export interface ServiceAppOptions {
  service: string;
  bodyLimitBytes: number;
  logLevel?: string;
  loggerEnabled?: boolean;
  prettyLogs?: boolean;
  /** Optional custom Pino destination stream for logs (e.g., OTel/file/test sink). */
  logDestination?: DestinationStream;
  trustProxy?: boolean | string | string[];
  /** Optional URL redactor for canonical request logs (e.g., masking secret webhook path tokens). */
  redactRequestUrl?: (url: string) => string;
  rateLimit?: RateLimitPluginOptions;
  /** Exposes Prometheus `/metrics` (via `@prometheus-io/client`). Defaults to `false` for public ingress safety. */
  enableMetrics?: boolean;
  /** Metric name prefix (defaults to `'service'`). */
  metricsPrefix?: string;
  /** Optional callback to register domain-specific Prometheus collectors on the shared `/metrics` registry. */
  registerMetrics?: (registry: Registry) => void;
  /** Exposes auto-generated OpenAPI 3.1 JSON at `/openapi.json` (via `@fastify/swagger` + Zod). */
  enableOpenApi?: boolean;
  /** OpenAPI document title (defaults to `options.service`). */
  openApiTitle?: string;
  /** OpenAPI document description. */
  openApiDescription?: string;
  /** OpenAPI contact metadata. */
  openApiContact?: { name: string; url?: string; email?: string };
  /** OpenAPI top-level tag definitions. */
  openApiTags?: Array<{ name: string; description?: string }>;
  /** Optional dependency readiness probe powering `GET /readyz` (`200` healthy / `503` degraded). */
  readinessCheck?: () => Promise<void>;
}

export type TypedFastifyInstance = ReturnType<FastifyInstance['withTypeProvider']>;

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
  app.get('/openapi.json', { schema: { hide: true } }, async () => app.swagger());
}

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
  if (options.enableMetrics) {
    attachPrometheusMetrics(
      app,
      options.service,
      options.metricsPrefix ?? 'service',
      options.registerMetrics,
    );
  }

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
