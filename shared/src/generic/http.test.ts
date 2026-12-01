import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { assertPgRole } from './db.js';
import { parseEnv } from './env.js';
import { ConflictError } from './errors.js';
import { createServiceApp } from './http.js';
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
    });
    expect(parseEnv(schema, { DATABASE_URL: 'postgres://localhost/resale' })).toEqual({
      DATABASE_URL: 'postgres://localhost/resale',
      PORT: 8080,
    });
    expect(() => parseEnv(schema, { PORT: 'abc' })).toThrow(/Invalid environment configuration/);

    expect(assertPgRole('resale_app')).toBe('resale_app');
    expect(() => assertPgRole('resale_app; DROP TABLE items')).toThrow(/Invalid PostgreSQL role/);
  });
});
