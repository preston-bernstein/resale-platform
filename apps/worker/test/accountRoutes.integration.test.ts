import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createKeyRing } from '#generic/security/crypto.js';
import { createFakeSidecar, type FakeSidecarOptions } from '#test/fakeSidecar.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp } from '../src/worker.js';

const keyRing = createKeyRing(
  { 1: '5555555555555555555555555555555555555555555555555555555555555555' },
  1,
);
const PASSWORD = 'correct-horse-battery';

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

async function start(options: FakeSidecarOptions = {}, dryRun = false) {
  const fake = createFakeSidecar(options);
  const app = await createOperatorApiApp(ctx.pool, {
    loggerEnabled: false,
    keyRing,
    fetchImpl: fake.fetch,
    automation: { sidecar: { baseUrl: 'http://sidecar.test' }, dryRun, profileRoot: '/profiles' },
  });
  const headers = () => ({ 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' });
  const post = (url: string, payload: object) =>
    app.inject({ method: 'POST', url, headers: headers(), payload });
  const events = async () => {
    const res = await app.inject({ method: 'GET', url: '/api/account/events', headers: headers() });
    return res.json<{ events: Event[] }>().events;
  };
  const finished = async (flowId: string) => {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const mine = (await events()).filter((e) => e.flowId === flowId);
      if (mine[0] && mine[0].state !== 'running') return mine;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('flow never finished');
  };
  return { app, post, events, finished, fake, headers };
}

const flowBody = { email: 'seller@example.com', password: PASSWORD, consent: true };

async function runFlow(kind: 'sign_in' | 'sign_up', options: FakeSidecarOptions, dryRun = false) {
  const server = await start(options, dryRun);
  const res = await server.post('/api/channels/poshmark/account/flows', { kind, ...flowBody });
  expect(res.statusCode).toBe(202);
  const history = await server.finished(res.json<{ flowId: string }>().flowId);
  return { ...server, history };
}

const signedInPage = { pages: { 'https://poshmark.com/login': { content: 'Marketplace' } } };

describe('account flows', () => {
  it('signs in in the background and records each state', async () => {
    const { history } = await runFlow('sign_in', signedInPage);
    expect(history.map((e) => [e.action, e.state])).toEqual([
      ['sign_in', 'succeeded'],
      ['sign_in', 'running'],
    ]);
  });

  it('asks for the operator when the marketplace shows a challenge', async () => {
    const pages = { 'https://poshmark.com/login': { content: 'Enter the verification code' } };
    const { history } = await runFlow('sign_in', { pages });
    expect(history[0]).toMatchObject({ state: 'needs_user', code: 'CHALLENGE' });
    expect(history[0]?.title).toBeTruthy();
  });

  it('fills the sign-up form and stops before submitting under dry run', async () => {
    const { history, fake } = await runFlow('sign_up', {}, true);
    expect(history[0]).toMatchObject({ action: 'sign_up', state: 'needs_user', code: 'DRY_RUN' });
    expect(fake.calls.some((call) => call.body?.['selector'] === '#create')).toBe(false);
  });

  it('asks for email verification after a submitted sign-up', async () => {
    const { history } = await runFlow('sign_up', {});
    expect(history[0]).toMatchObject({ state: 'needs_user', code: 'VERIFY_ACCOUNT' });
  });

  it('records a failure with its code and never stores the password in history', async () => {
    const { history, events } = await runFlow('sign_in', {
      failRoute: { match: 'POST /v1/contexts', status: 500 },
    });
    expect(history[0]).toMatchObject({ state: 'failed', code: 'SIDECAR_ERROR' });
    expect(JSON.stringify(await events())).not.toContain(PASSWORD);
  });

  it('refuses a flow without consent', async () => {
    const { post } = await start();
    const res = await post('/api/channels/poshmark/account/flows', {
      kind: 'sign_in',
      ...flowBody,
      consent: false,
    });
    expect(res.statusCode).toBe(400);
  });
});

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
