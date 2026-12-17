import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { createTestDb, insertTestItem, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp, runWorkerTick } from '../src/worker.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

type OperatorApp = Awaited<ReturnType<typeof createOperatorApiApp>>;

const TENANT_JSON = () => ({ 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' });

async function expectDocsAndProbes(app: OperatorApp) {
  const opDocs = await app.inject({ method: 'GET', url: '/openapi.json' });
  expect(opDocs.statusCode).toBe(200);
  const spec = opDocs.json<{ paths: Record<string, unknown> }>();
  expect(spec.paths['/api/reservations/local-pickup']).toBeDefined();
  const committedSpec = JSON.parse(
    readFileSync(path.join(REPO_ROOT, 'docs/openapi/operator-api.json'), 'utf8'),
  ) as Record<string, unknown>;
  expect(spec).toEqual(committedSpec);

  const opMetrics = await app.inject({ method: 'GET', url: '/metrics' });
  expect(opMetrics.statusCode).toBe(200);
  expect(opMetrics.body).toContain('resale_http_requests_total');

  // Query strings on public probes must not trigger 401
  const readyRes = await app.inject({ method: 'GET', url: '/readyz?probe=1' });
  expect(readyRes.statusCode).toBe(200);
}

async function expectTenantAndValidationErrors(app: OperatorApp, itemId: string) {
  const missingTenant = await app.inject({
    method: 'POST',
    url: '/api/reservations/local-pickup',
    headers: { 'x-request-id': 'trace-unauth-1' },
    payload: {},
  });
  expect(missingTenant.statusCode).toBe(401);
  expect(missingTenant.json()).toMatchObject({ code: 'UNAUTHORIZED', requestId: 'trace-unauth-1' });

  const invalidTenant = await app.inject({
    method: 'POST',
    url: '/api/reservations/local-pickup',
    headers: { 'x-tenant-id': 'not-a-uuid' },
    payload: {},
  });
  expect(invalidTenant.statusCode).toBe(400);
  expect(invalidTenant.json()).toMatchObject({ code: 'BAD_REQUEST' });

  const badHold = await app.inject({
    method: 'POST',
    url: '/api/reservations/local-pickup',
    headers: TENANT_JSON(),
    payload: { itemId, channel: 'fb_marketplace', agreedPriceCents: -50, buyerLabel: 'Sam' },
  });
  expect(badHold.statusCode).toBe(400);
}

function holdRequest(app: OperatorApp, payload: object) {
  return app.inject({
    method: 'POST',
    url: '/api/reservations/local-pickup',
    headers: TENANT_JSON(),
    payload,
  });
}

async function holdConflictAndRelease(app: OperatorApp, itemId: string) {
  const base = { itemId, channel: 'fb_marketplace', agreedPriceCents: 35000 };
  const holdRes = await holdRequest(app, { ...base, buyerLabel: 'Sam', holdMinutes: 60 });
  expect(holdRes.statusCode).toBe(201);
  const { reservationId } = holdRes.json<{ reservationId: string }>();

  const dupHold = await holdRequest(app, { ...base, buyerLabel: 'Alex' });
  expect(dupHold.statusCode).toBe(409);

  const relRes = await app.inject({
    method: 'POST',
    url: `/api/reservations/${reservationId}/release`,
    headers: { 'x-tenant-id': ctx.tenantA },
  });
  expect(relRes.statusCode).toBe(200);
}

it('serves LAN operator API (OpenAPI, Prometheus /metrics, Zod validation, local pickup reservations) and worker tick', async () => {
  let itemId = '';
  await ctx.asTenant(ctx.tenantA, async (tx) => {
    itemId = await insertTestItem(tx, {
      category: 'music_gear',
      title: 'Strymon BigSky',
      status: 'Listed',
      listingPriceCents: 38000,
    });
  });

  const opApp = await createOperatorApiApp(ctx.pool, { loggerEnabled: false });
  try {
    await expectDocsAndProbes(opApp);
    await expectTenantAndValidationErrors(opApp, itemId);
    await holdConflictAndRelease(opApp, itemId);

    const tick = await runWorkerTick(ctx.pool, new InMemoryAlertSink());
    expect(tick).toMatchObject({
      manualTasksReconciled: 0,
      expiredReservationsAlerted: 0,
      syncJobsProcessed: 0,
    });
  } finally {
    await opApp.close();
  }
});
