import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { assertPgRole } from './db.js';
import { optionalEnv, parseEnv } from './env.js';
import { ConflictError, DomainError, HTTP_STATUS } from './errors.js';
import { createServiceApp, registerGracefulShutdown } from './http.js';
import { createLogger, LOGGER_REDACT_PATHS } from './logger.js';

describe('shared/generic/http + logger + env + db guards', () => {
  it('configures Fastify service with @fastify/rate-limit, @fastify/helmet, healthz/readyz, x-request-id, Pino, env & role guards', async () => {
    let dbReady = true;
    const app = await createServiceApp({
      service: 'test-svc',
      bodyLimitBytes: 1024,
      loggerEnabled: false,
      rateLimit: { max: 2, timeWindow: '1 minute' },
      readinessCheck: async () => {
        if (!dbReady) throw new Error('db down');
      },
    });
    app.get('/ping', async () => ({ pong: true }));
    app.get('/conflict', { config: { rateLimit: false } }, async () => {
      throw new ConflictError('Already reserved', 'ITEM_RESERVED', { itemId: 'item-1' });
    });
    try {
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

      // Rate limit applies to application routes while /healthz & /readyz stay exempt
      expect((await app.inject({ method: 'GET', url: '/ping' })).statusCode).toBe(200);
      expect((await app.inject({ method: 'GET', url: '/ping' })).statusCode).toBe(200);
      expect((await app.inject({ method: 'GET', url: '/ping' })).statusCode).toBe(429);
      expect((await app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(200);
    } finally {
      await app.close();
    }

    expect(createLogger('test-svc', { enabled: false })).toBeDefined();
    expect(LOGGER_REDACT_PATHS).toContain('req.headers.authorization');

    const schema = z.object({
      DATABASE_URL: z.string().min(1),
      PORT: z.coerce.number().int().positive().default(8080),
      OPT_SECRET: optionalEnv(z.string().trim().min(1)),
    });
    expect(
      parseEnv(schema, { DATABASE_URL: 'postgres://localhost/resale', OPT_SECRET: '   ' }),
    ).toEqual({
      DATABASE_URL: 'postgres://localhost/resale',
      PORT: 8080,
      OPT_SECRET: undefined,
    });
    expect(
      parseEnv(schema, { DATABASE_URL: 'postgres://localhost/resale', OPT_SECRET: '  tok  ' }),
    ).toEqual({
      DATABASE_URL: 'postgres://localhost/resale',
      PORT: 8080,
      OPT_SECRET: 'tok',
    });
    expect(() => parseEnv(schema, { PORT: 'abc' })).toThrow(/Invalid environment configuration/);

    expect(assertPgRole('resale_app')).toBe('resale_app');
    expect(() => assertPgRole('resale_app; DROP TABLE items')).toThrow(/Invalid PostgreSQL role/);
  });

  it('emits canonical wide-event JSON logs with request_id, W3C traceparent, and silent healthy probes', async () => {
    const entries: Record<string, unknown>[] = [];
    const sink = new Writable({
      write(chunk: Buffer | string, _enc, cb) {
        const line = chunk.toString().trim();
        if (line) entries.push(JSON.parse(line) as Record<string, unknown>);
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
    app.get('/items/:tok', async () => ({ ok: true }));
    app.get('/zod-fail', async () => {
      z.object({ count: z.number() }).parse({ count: 'nope' });
      return { ok: true };
    });
    app.get('/dep-fail', async () => {
      throw new DomainError('Upstream timeout', {
        code: 'UPSTREAM_TIMEOUT',
        httpStatus: HTTP_STATUS.BAD_GATEWAY,
      });
    });
    app.get('/boom', async () => {
      throw new Error('boom');
    });

    try {
      const traceparent = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
      await app.inject({ method: 'GET', url: '/healthz' });
      const okRes = await app.inject({
        method: 'GET',
        url: '/items/secret-tok?apikey=leaked',
        headers: { 'x-request-id': 'req-obs-1', traceparent },
      });
      expect(okRes.statusCode).toBe(200);
      expect(okRes.headers['traceparent']).toBe(traceparent);

      // All-zero W3C traceparent must be rejected (never echoed or logged as trace_id)
      const zeroTraceRes = await app.inject({
        method: 'GET',
        url: '/items/ok',
        headers: {
          'x-request-id': 'req-zero-trace',
          traceparent: '00-00000000000000000000000000000000-00f067aa0ba902b7-01',
        },
      });
      expect(zeroTraceRes.headers['traceparent']).toBeUndefined();

      const zodRes = await app.inject({ method: 'GET', url: '/zod-fail' });
      expect(zodRes.statusCode).toBe(400);
      expect(zodRes.json().code).toBe('VALIDATION_ERROR');

      const depRes = await app.inject({ method: 'GET', url: '/dep-fail' });
      expect(depRes.statusCode).toBe(502);
      expect(depRes.json().code).toBe('UPSTREAM_TIMEOUT');

      const errRes = await app.inject({
        method: 'GET',
        url: '/boom',
        headers: { 'x-request-id': 'req-obs-2' },
      });
      expect(errRes.statusCode).toBe(500);

      const closeHandle = registerGracefulShutdown(async () => {}, 50);
      closeHandle.uninstall();

      // Healthy /healthz produces zero access log lines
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

      const depLog = entries.find((e) => e['event'] === 'http.error.domain');
      expect(depLog).toMatchObject({ level: 'error', code: 'UPSTREAM_TIMEOUT' });

      const unhandledLog = entries.find((e) => e['event'] === 'http.error.unhandled');
      expect(unhandledLog).toMatchObject({
        level: 'error',
        request_id: 'req-obs-2',
        err_type: 'Error',
      });
    } finally {
      await app.close();
    }
  });
});
