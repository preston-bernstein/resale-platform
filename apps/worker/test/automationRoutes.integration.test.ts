import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKeyRing } from '#generic/security/crypto.js';
import { createFakeSidecar } from '#test/fakeSidecar.js';
import { createTestDb, insertTestItem, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp } from '../src/worker.js';

const keyRing = createKeyRing(
  { 1: '5555555555555555555555555555555555555555555555555555555555555555' },
  1,
);

let ctx: TestDbContext;
beforeEach(async () => {
  ctx = await createTestDb();
});
afterEach(async () => {
  await ctx?.pool.close();
});

const headers = () => ({ 'x-tenant-id': ctx.tenantA });
const jsonHeaders = () => ({ ...headers(), 'content-type': 'application/json' });
const LISTING = {
  itemId: '33333333-3333-4333-8333-333333333333',
  title: 'Blue Jacket',
  description: 'Barely worn',
  conditionLabel: 'Good',
  priceCents: 4500,
  photoKeys: [],
};

async function appWithSidecar(configured = true) {
  const fake = createFakeSidecar();
  const app = await createOperatorApiApp(ctx.pool, {
    loggerEnabled: false,
    keyRing,
    fetchImpl: fake.fetch,
    automation: configured
      ? { sidecar: { baseUrl: 'http://sidecar.test' }, dryRun: true, profileRoot: '/profiles' }
      : undefined,
  });
  return { app, fake };
}

interface Entry {
  id: string;
  executionModes: string[];
  automation: null | {
    recipe: string;
    selectable: boolean;
    dryRun: boolean;
    sidecarConfigured: boolean;
  };
}

async function listChannels(app: Awaited<ReturnType<typeof appWithSidecar>>['app']) {
  const res = await app.inject({ method: 'GET', url: '/api/channels', headers: headers() });
  return res.json<{ channels: Entry[] }>().channels;
}

describe('automation operator routes', () => {
  it('lists automated mode as unverified and not selectable until consent', async () => {
    const { app } = await appWithSidecar();
    let posh = (await listChannels(app)).find((c) => c.id === 'poshmark');
    expect(posh?.executionModes).toEqual(['assisted', 'automated']);
    expect(posh?.automation).toEqual({
      recipe: 'unverified',
      sidecarConfigured: true,
      dryRun: true,
      selectable: false,
    });
    expect((await listChannels(app)).find((c) => c.id === 'ebay')?.automation).toBeNull();
    await app.inject({
      method: 'POST',
      url: '/api/channels/poshmark/consent',
      headers: jsonHeaders(),
      payload: { enabled: true },
    });
    posh = (await listChannels(app)).find((c) => c.id === 'poshmark');
    expect(posh?.automation?.selectable).toBe(true);
  });

  it('refuses a dry run without consent', async () => {
    const { app, fake } = await appWithSidecar();
    const res = await app.inject({
      method: 'POST',
      url: '/api/channels/poshmark/automation/dry-run',
      headers: jsonHeaders(),
      payload: LISTING,
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(fake.calls).toHaveLength(0);
  });
});

it('runs the Facebook inbox sync route and reports no session before login', async () => {
  const { app, fake } = await appWithSidecar();
  await app.inject({
    method: 'POST',
    url: '/api/channels/fb_marketplace/consent',
    headers: jsonHeaders(),
    payload: { enabled: true },
  });
  const res = await app.inject({
    method: 'POST',
    url: '/api/channels/fb_marketplace/automation/inbox/sync',
    headers: headers(),
  });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toMatchObject({ mode: 'dry_run', reason: 'no_session', replied: 0 });
  expect(fake.calls).toHaveLength(0);
});

it('queues an automated sync job for a consented Facebook Marketplace listing', async () => {
  const itemId = await ctx.asTenant(ctx.tenantA, (tx) =>
    insertTestItem(tx, { title: 'Blue Jacket', status: 'Listed', listingPriceCents: 4500 }),
  );
  const { app } = await appWithSidecar();
  await app.inject({
    method: 'POST',
    url: '/api/channels/fb_marketplace/consent',
    headers: jsonHeaders(),
    payload: { enabled: true },
  });
  const res = await app.inject({
    method: 'POST',
    url: `/api/items/${itemId}/cross-list`,
    headers: jsonHeaders(),
    payload: { channels: ['fb_marketplace'] },
  });
  expect(res.statusCode).toBe(201);
  expect(res.json()).toEqual({ queuedApiJobs: 1, createdManualTasks: [] });
  const rows = await ctx.asTenant(ctx.tenantA, (tx) =>
    tx.query<{ execution_mode: string; status: string }>(
      "SELECT execution_mode, status FROM listings.channel_listings WHERE channel = 'fb_marketplace'",
    ),
  );
  expect(rows.rows[0]).toEqual({ execution_mode: 'automated', status: 'queued' });
});

describe('automation operator routes: dry run and login', () => {
  it('runs a dry run after consent and reports the planned steps', async () => {
    const { app, fake } = await appWithSidecar();
    await app.inject({
      method: 'POST',
      url: '/api/channels/mercari/consent',
      headers: jsonHeaders(),
      payload: { enabled: true },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/channels/mercari/automation/dry-run',
      headers: jsonHeaders(),
      payload: LISTING,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ mode: string; reason: string; reports: { steps: unknown[] }[] }>();
    expect(body).toMatchObject({ mode: 'dry_run', reason: 'no_session' });
    expect(body.reports[0]?.steps.length).toBeGreaterThan(1);
    expect(fake.openContexts.size).toBe(0);
  });

  it('stores a login without ever echoing the password', async () => {
    const { app } = await appWithSidecar();
    await app.inject({
      method: 'POST',
      url: '/api/channels/grailed/consent',
      headers: jsonHeaders(),
      payload: { enabled: true },
    });
    const res = await app.inject({
      method: 'PUT',
      url: '/api/channels/grailed/automation/login',
      headers: jsonHeaders(),
      payload: { username: 'seller@example.test', password: 'pw-SECRET-123' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ stored: true });
    expect(res.body).not.toContain('SECRET');
    const login = await app.inject({
      method: 'POST',
      url: '/api/channels/grailed/automation/login',
      headers: headers(),
    });
    expect(login.statusCode).toBe(200);
    expect(login.json()).toMatchObject({ mode: 'dry_run', loggedIn: false });
    expect(login.body).not.toContain('SECRET');
  });
});

describe('automation operator routes: probe and errors', () => {
  it('probes public pages with no consent', async () => {
    const { app, fake } = await appWithSidecar();
    const res = await app.inject({
      method: 'POST',
      url: '/api/channels/depop/automation/probe',
      headers: headers(),
    });
    expect(res.statusCode).toBe(200);
    expect(
      res.json<{ report: { steps: { httpStatus: number }[] } }>().report.steps[0]?.httpStatus,
    ).toBe(200);
    expect(fake.openContexts.size).toBe(0);
  });

  it('answers 503 when no sidecar is configured', async () => {
    const { app } = await appWithSidecar(false);
    const res = await app.inject({
      method: 'POST',
      url: '/api/channels/depop/automation/probe',
      headers: headers(),
    });
    expect(res.statusCode).toBe(503);
  });

  it('rejects channels that have no recipe', async () => {
    const { app } = await appWithSidecar();
    const res = await app.inject({
      method: 'POST',
      url: '/api/channels/ebay/automation/probe',
      headers: headers(),
    });
    expect(res.statusCode).toBe(400);
  });
});
