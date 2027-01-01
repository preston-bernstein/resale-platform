import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKeyRing } from '#generic/security/crypto.js';
import { createFakeSidecar } from '#test/fakeSidecar.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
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

interface Event {
  channel: string;
  flowId: string | null;
  action: string;
  state: string;
  code: string | null;
  title: string | null;
}

async function start() {
  const fake = createFakeSidecar();
  const app = await createOperatorApiApp(ctx.pool, {
    loggerEnabled: false,
    keyRing,
    fetchImpl: fake.fetch,
    automation: {
      sidecar: { baseUrl: 'http://sidecar.test' },
      dryRun: false,
      profileRoot: '/profiles',
    },
  });
  const headers = () => ({ 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' });
  const post = (url: string, payload: object) =>
    app.inject({ method: 'POST', url, headers: headers(), payload });
  const events = async () => {
    const res = await app.inject({ method: 'GET', url: '/api/account/events', headers: headers() });
    return res.json<{ events: Event[] }>().events;
  };
  return { app, post, events, headers };
}

describe('account history of the other operations', () => {
  it('records successful and failed account changes', async () => {
    const { post, events } = await start();
    await post('/api/channels/poshmark/consent', { enabled: true });
    await post('/api/channels/reverb/test', {});
    const [failed, added] = await events();
    expect(added).toMatchObject({ channel: 'poshmark', action: 'consent', state: 'succeeded' });
    expect(failed).toMatchObject({ channel: 'reverb', action: 'test', state: 'failed' });
  });

  it('lists every error it can report', async () => {
    const { app, headers } = await start();
    const res = await app.inject({ method: 'GET', url: '/api/account/errors', headers: headers() });
    const codes = res.json<{ errors: { code: string }[] }>().errors.map((e) => e.code);
    expect(codes).toEqual(expect.arrayContaining(['CHALLENGE', 'DRY_RUN', 'SIDECAR_UNAVAILABLE']));
  });
});
