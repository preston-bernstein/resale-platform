import { Writable } from 'node:stream';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { assertPgRole } from '../db.js';
import { optionalEnv, parseEnv } from '../env.js';
import { ConflictError, DomainError, HTTP_STATUS } from '../errors.js';
import { createLogger, LOGGER_REDACT_PATHS } from '../logging/logger.js';
import { createPrometheusMetrics, createServiceApp, registerGracefulShutdown } from './http.js';

type ServiceApp = Awaited<ReturnType<typeof createServiceApp>>;

async function withApp(app: ServiceApp, run: (app: ServiceApp) => Promise<void>) {
  try {
    await run(app);
  } finally {
    await app.close();
  }
}

async function readinessApp(isReady: () => boolean, rateLimitMax: number) {
  const app = await createServiceApp({
    service: 'test-svc',
    bodyLimitBytes: 1024,
    loggerEnabled: false,
    rateLimit: { max: rateLimitMax, timeWindow: '1 minute' },
    readinessCheck: () => {
      if (!isReady()) return Promise.reject(new Error('db down'));

      return Promise.resolve();
    },
  });
  app.get('/ping', () => ({ pong: true }));
  app.get('/conflict', { config: { rateLimit: false } }, () => {
    throw new ConflictError('Already reserved', 'ITEM_RESERVED', { itemId: 'item-1' });
  });
  return app;
}

it('maps domain errors to JSON with the request id', async () => {
  await withApp(await readinessApp(() => true, 2), async (app) => {
    const conflictRes = await app.inject({
      method: 'GET',
      url: '/conflict',
      headers: { 'x-request-id': 'req-err-1' },
    });
    expect(conflictRes.statusCode).toBe(409);
    expect(conflictRes.json()).toEqual({
      error: 'Already reserved',
      code: 'ITEM_RESERVED',
      requestId: 'req-err-1',
      details: { itemId: 'item-1' },
    });
  });
});

it('serves healthz with security headers and readyz that follows the readiness check', async () => {
  let dbReady = true;
  await withApp(await readinessApp(() => dbReady, 2), async (app) => {
    const r1 = await app.inject({
      method: 'GET',
      url: '/healthz',
      headers: { 'x-request-id': 'req-trace-123' },
    });
    expect(r1.statusCode).toBe(200);
    expect(r1.headers['x-content-type-options']).toBe('nosniff');
    expect(r1.headers['x-request-id']).toBe('req-trace-123');

    const readyOk = await app.inject({ method: 'GET', url: '/readyz' });
    expect(readyOk.statusCode).toBe(200);
    expect(readyOk.json()).toEqual({ ok: true, ready: true, service: 'test-svc' });

    dbReady = false;
    const readyFail = await app.inject({ method: 'GET', url: '/readyz' });
    expect(readyFail.statusCode).toBe(503);
    expect(readyFail.json()).toEqual({ ok: false, ready: false, service: 'test-svc' });
  });
});

it('rate limits application routes while healthz stays exempt', async () => {
  await withApp(await readinessApp(() => true, 2), async (app) => {
    expect((await app.inject({ method: 'GET', url: '/ping' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/ping' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/ping' })).statusCode).toBe(429);
    expect((await app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(200);
  });
});

it('builds a logger with redaction paths and guards env and role parsing', () => {
  expect(createLogger('test-svc', { enabled: false })).toBeDefined();
  expect(LOGGER_REDACT_PATHS).toContain('req.headers.authorization');

  const schema = z.object({
    DATABASE_URL: z.string().min(1),
    PORT: z.coerce.number().int().positive().default(8080),
    OPT_SECRET: optionalEnv(z.string().trim().min(1)),
  });
  const base = { DATABASE_URL: 'postgres://localhost/resale', PORT: 8080 };
  expect(parseEnv(schema, { DATABASE_URL: base.DATABASE_URL, OPT_SECRET: '   ' })).toEqual({
    ...base,
    OPT_SECRET: undefined,
  });
  expect(parseEnv(schema, { DATABASE_URL: base.DATABASE_URL, OPT_SECRET: '  tok  ' })).toEqual({
    ...base,
    OPT_SECRET: 'tok',
  });
  expect(() => parseEnv(schema, { PORT: 'abc' })).toThrow(/Invalid environment configuration/);

  expect(assertPgRole('resale_app')).toBe('resale_app');
  expect(() => assertPgRole('resale_app; DROP TABLE items')).toThrow(/Invalid PostgreSQL role/);
});

type LogEntry = Record<string, unknown>;

async function observedApp(entries: LogEntry[]) {
  const sink = new Writable({
    write(chunk: Buffer | string, _enc, cb) {
      const line = chunk.toString().trim();
      if (line) entries.push(JSON.parse(line) as LogEntry);
      cb();
    },
  });
  const app = await createServiceApp({
    service: 'obs-svc',
    bodyLimitBytes: 1024,
    logDestination: sink,
    enableOpenApi: true,
    openApiTitle: 'Obs API',
    openApiDescription: 'Test OpenAPI',
    openApiContact: { name: 'Ops' },
    openApiTags: [{ name: 'test', description: 'Test tag' }],
    redactRequestUrl: (url) => url.replace('/secret-tok', '/[REDACTED]'),
  });
  app.get('/items/:tok', () => ({ ok: true }));
  app.get('/zod-fail', () => {
    z.object({ count: z.number() }).parse({ count: 'nope' });
    return { ok: true };
  });
  app.get('/dep-fail', () => {
    throw new DomainError('Upstream timeout', {
      code: 'UPSTREAM_TIMEOUT',
      httpStatus: HTTP_STATUS.BAD_GATEWAY,
    });
  });
  app.get('/boom', () => {
    throw new Error('boom');
  });
  return app;
}

const TRACEPARENT = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';

it('emits canonical wide-event JSON request logs with request_id and W3C trace_id', async () => {
  const entries: LogEntry[] = [];
  await withApp(await observedApp(entries), async (app) => {
    await app.inject({ method: 'GET', url: '/healthz' });
    const okRes = await app.inject({
      method: 'GET',
      url: '/items/secret-tok?apikey=leaked',
      headers: { 'x-request-id': 'req-obs-1', traceparent: TRACEPARENT },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.headers['traceparent']).toBe(TRACEPARENT);

    const closeHandle = registerGracefulShutdown(async () => {
      /* no-op */
    }, 50);
    closeHandle.uninstall();

    expect(entries.some((e) => e['route'] === '/healthz')).toBe(false);
    const okLog = entries.find(
      (e) => e['event'] === 'http.request.completed' && e['request_id'] === 'req-obs-1',
    );
    expect(okLog).toMatchObject({
      schema_version: 1,
      level: 'info',
      service: 'obs-svc',
      event: 'http.request.completed',
      request_id: 'req-obs-1',
      trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
      route: '/items/:tok',
      url: '/items/[REDACTED]',
      status_code: 200,
    });
  });
});

it('rejects an all-zero W3C traceparent instead of echoing it', async () => {
  await withApp(await observedApp([]), async (app) => {
    const zeroTraceRes = await app.inject({
      method: 'GET',
      url: '/items/ok',
      headers: {
        'x-request-id': 'req-zero-trace',
        traceparent: '00-00000000000000000000000000000000-00f067aa0ba902b7-01',
      },
    });
    expect(zeroTraceRes.headers['traceparent']).toBeUndefined();
  });
});

it('maps zod and upstream failures to JSON errors and logs domain errors', async () => {
  const entries: LogEntry[] = [];
  await withApp(await observedApp(entries), async (app) => {
    const zodRes = await app.inject({ method: 'GET', url: '/zod-fail' });
    expect(zodRes.statusCode).toBe(400);
    expect(zodRes.json<{ code: string }>().code).toBe('VALIDATION_ERROR');

    const depRes = await app.inject({ method: 'GET', url: '/dep-fail' });
    expect(depRes.statusCode).toBe(502);
    expect(depRes.json<{ code: string }>().code).toBe('UPSTREAM_TIMEOUT');

    const depLog = entries.find((e) => e['event'] === 'http.error.domain');
    expect(depLog).toMatchObject({ level: 'error', code: 'UPSTREAM_TIMEOUT' });
  });
});

it('logs unhandled errors with the request id and error type', async () => {
  const entries: LogEntry[] = [];
  await withApp(await observedApp(entries), async (app) => {
    const errRes = await app.inject({
      method: 'GET',
      url: '/boom',
      headers: { 'x-request-id': 'req-obs-2' },
    });
    expect(errRes.statusCode).toBe(500);
    const unhandledLog = entries.find((e) => e['event'] === 'http.error.unhandled');
    expect(unhandledLog).toMatchObject({
      level: 'error',
      request_id: 'req-obs-2',
      err_type: 'Error',
    });
  });
});

it('counts requests into a shared registry that a separate metrics app serves, never the public app', async () => {
  const metrics = createPrometheusMetrics('test-svc', 'test');
  const publicApp = await createServiceApp({
    service: 'test-svc',
    bodyLimitBytes: 1024,
    loggerEnabled: false,
    countRequestsInto: metrics,
  });
  const metricsApp = await createServiceApp({
    service: 'test-svc-metrics',
    bodyLimitBytes: 1024,
    loggerEnabled: false,
    serveMetricsFrom: metrics,
  });
  publicApp.get('/ping', () => ({ pong: true }));
  try {
    await publicApp.inject({ method: 'GET', url: '/ping' });
    expect((await publicApp.inject({ method: 'GET', url: '/metrics' })).statusCode).toBe(404);
    const scrape = await metricsApp.inject({ method: 'GET', url: '/metrics' });
    expect(scrape.statusCode).toBe(200);
    expect(scrape.body).toContain(
      'test_http_requests_total{service="test-svc",method="GET",route="/ping",status_code="200"} 1',
    );
  } finally {
    await publicApp.close();
    await metricsApp.close();
  }
});
