import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withTenantTx } from '#generic/db.js';
import { createKeyRing } from '#generic/security/crypto.js';
import { createFakeSidecar, type FakeSidecarOptions } from '#test/fakeSidecar.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import {
  type AdapterListingPayload,
  AUTOMATION_RECIPES,
  type AutomationRuntime,
  ChannelCooldownError,
  ConnectorGatingError,
  recordCircuitFailure,
  runAutomatedOperation,
  runAutomationDryRun,
  runAutomationLogin,
  runAutomationProbe,
  saveAutomationLogin,
  setChannelAutomationConsent,
} from '../src/index.js';

const keyRing = createKeyRing(
  { 1: '4444444444444444444444444444444444444444444444444444444444444444' },
  1,
);
const PAYLOAD: AdapterListingPayload = {
  itemId: '33333333-3333-4333-8333-333333333333',
  title: 'Blue Jacket',
  description: 'Barely worn',
  conditionLabel: 'Good',
  priceCents: 4500,
  photoKeys: ['k1'],
};
const recipe = AUTOMATION_RECIPES.poshmark;
const submitSelector = recipe.operations.create?.find((s) => s.submit)?.selector;
const loginOk: FakeSidecarOptions = {
  urlAfterClick: `${recipe.origin}/feed`,
  pages: { [`${recipe.origin}/feed`]: { content: `Welcome ${recipe.loggedInMarkers[0]}` } },
};

let ctx: TestDbContext;
beforeEach(async () => {
  ctx = await createTestDb();
});
afterEach(async () => {
  await ctx?.pool.close();
});

function runtime(sidecar: FakeSidecarOptions = {}, overrides: Partial<AutomationRuntime> = {}) {
  const fake = createFakeSidecar(sidecar);
  const rt: AutomationRuntime = {
    pool: ctx.pool,
    keyRing,
    sidecar: { baseUrl: 'http://sidecar.test', fetchImpl: fake.fetch },
    dryRun: true,
    profileRoot: '/profiles',
    sleep: () => Promise.resolve(),
    photos: {
      put: () => Promise.resolve({ sizeBytes: 0 }),
      get: () => Promise.resolve(Buffer.from('jpeg-bytes')),
      delete: () => Promise.resolve(),
    },
    ...overrides,
  };
  return { fake, rt };
}

const consent = (enabled = true) =>
  withTenantTx(
    ctx.pool,
    ctx.tenantA,
    (tx) => setChannelAutomationConsent(tx, { channel: 'poshmark', enabled }),
    { role: 'resale_app' },
  );

async function loggedInRuntime(overrides: Partial<AutomationRuntime> = {}, sidecar = loginOk) {
  await consent();
  await saveAutomationLogin({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'poshmark',
    username: 'seller@example.test',
    password: 'p4ss-w0rd-SECRET',
  });
  const first = runtime(sidecar, { dryRun: false, ...overrides });
  const login = await runAutomationLogin({
    runtime: first.rt,
    tenantId: ctx.tenantA,
    channel: 'poshmark',
  });
  expect(login.loggedIn).toBe(true);
  return runtime(
    { urlAfterClick: `${recipe.origin}/listing/abc123` },
    { dryRun: false, ...overrides },
  );
}

const create = (rt: AutomationRuntime) =>
  runAutomatedOperation({
    runtime: rt,
    tenantId: ctx.tenantA,
    channel: 'poshmark',
    request: { kind: 'create', payload: PAYLOAD },
  });

describe('consent gate', () => {
  it('refuses with missing_consent when the tenant never opted in', async () => {
    const { fake, rt } = runtime();
    await expect(create(rt)).rejects.toThrow(/connection/i);
    expect(fake.calls).toHaveLength(0);
  });

  it('refuses with missing_consent after consent is revoked', async () => {
    await consent();
    await consent(false);
    const { fake, rt } = runtime();
    const err = await create(rt).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConnectorGatingError);
    expect(err).toMatchObject({ kind: 'missing_consent' });
    expect(fake.calls).toHaveLength(0);
  });

  it('refuses when the circuit is open', async () => {
    await consent();
    const { fake, rt } = runtime();
    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        const { rows } = await tx.query<{ id: string }>('SELECT id FROM channels.connections');
        const id = rows[0]!.id;
        for (let i = 0; i < 5; i++) await recordCircuitFailure(tx, id, 'boom');
      },
      { role: 'resale_app' },
    );
    await expect(create(rt)).rejects.toMatchObject({ kind: 'circuit_open' });
    expect(fake.calls).toHaveLength(0);
  });
});

describe('dry-run safety', () => {
  it('only navigates when uncredentialed, even with the dry-run flag off', async () => {
    await consent();
    const { fake, rt } = runtime({}, { dryRun: false });
    const out = await create(rt);
    expect(out.mode).toBe('dry_run');
    expect(out.reason).toBe('no_session');
    expect(fake.calls.some((c) => /\/(fill|click|upload)$/.test(c.path))).toBe(false);
    expect(fake.openContexts.size).toBe(0);
  });

  it('fills the form but skips the submit when the flag is on and a session exists', async () => {
    const live = await loggedInRuntime();
    const { fake, rt } = runtime({}, { dryRun: true });
    const out = await create(rt);
    expect(out.mode).toBe('dry_run');
    expect(out.reason).toBe('flag');
    expect(fake.calls.some((c) => c.path.endsWith('/fill'))).toBe(true);
    expect(
      fake.calls.filter((c) => c.path.endsWith('/click')).map((c) => c.body?.['selector']),
    ).not.toContain(submitSelector);
    expect(live.fake.openContexts.size).toBe(0);
  });

  it('records no pacing event for a dry run', async () => {
    await loggedInRuntime();
    const { rt } = runtime({}, { dryRun: true });
    await create(rt);
    const rows = await ctx.asTenant(ctx.tenantA, (tx) =>
      tx.query('SELECT 1 FROM channels.pacing_events'),
    );
    expect(rows.rows).toHaveLength(0);
  });

  it('operator dry run stays a dry run when the runtime flag is off', async () => {
    const live = await loggedInRuntime();
    const out = await runAutomationDryRun({
      runtime: live.rt,
      tenantId: ctx.tenantA,
      channel: 'poshmark',
      request: { kind: 'create', payload: PAYLOAD },
    });
    expect(out.mode).toBe('dry_run');
    expect(
      live.fake.calls.filter((c) => c.path.endsWith('/click')).map((c) => c.body?.['selector']),
    ).not.toContain(submitSelector);
  });
});

describe('live runs', () => {
  it('submits, records a pacing event and closes the circuit', async () => {
    const live = await loggedInRuntime();
    const out = await create(live.rt);
    expect(out).toMatchObject({ mode: 'live', reason: null });
    expect(out.reports[0]?.submitted).toBe(true);
    expect(
      live.fake.calls.filter((c) => c.path.endsWith('/click')).map((c) => c.body?.['selector']),
    ).toContain(submitSelector);
    const events = await ctx.asTenant(ctx.tenantA, (tx) =>
      tx.query<{ action_kind: string }>('SELECT action_kind FROM channels.pacing_events'),
    );
    expect(events.rows.map((r) => r.action_kind)).toEqual(['tier2_action']);
  });

  it('stops at the channel cap with a cooldown error and touches nothing', async () => {
    const live = await loggedInRuntime();
    for (let i = 0; i < recipe.pacing.cap; i++) await create(live.rt);
    const before = live.fake.calls.length;
    await expect(create(live.rt)).rejects.toBeInstanceOf(ChannelCooldownError);
    expect(live.fake.calls).toHaveLength(before);
  });

  it('counts a sidecar failure against the circuit breaker', async () => {
    await loggedInRuntime();
    const down = runtime(
      { failRoute: { match: 'POST /v1/contexts', status: 500 } },
      { dryRun: false },
    );
    await expect(create(down.rt)).rejects.toMatchObject({ code: 'SIDECAR_ERROR' });
    const health = await ctx.asTenant(ctx.tenantA, (tx) =>
      tx.query<{ consecutive_failures: number }>(
        'SELECT consecutive_failures FROM channels.connection_health',
      ),
    );
    expect(health.rows[0]?.consecutive_failures).toBe(1);
  });

  it('blocks a Poshmark relist inside the 60 day cooldown after a delist', async () => {
    const live = await loggedInRuntime();
    await runAutomatedOperation({
      runtime: live.rt,
      tenantId: ctx.tenantA,
      channel: 'poshmark',
      request: { kind: 'delist', externalListingId: 'abc123', itemId: PAYLOAD.itemId },
    });
    await expect(create(live.rt)).rejects.toBeInstanceOf(ChannelCooldownError);
  });
});

describe('login and credential storage', () => {
  it('stores the password encrypted and never in the report', async () => {
    await consent();
    await saveAutomationLogin({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'poshmark',
      username: 'seller@example.test',
      password: 'p4ss-w0rd-SECRET',
    });
    const raw = await ctx.asTenant(ctx.tenantA, (tx) =>
      tx.query<{ encrypted_payload: Uint8Array; auth_scheme: string }>(
        'SELECT encrypted_payload, auth_scheme FROM channels.credentials',
      ),
    );
    expect(raw.rows[0]?.auth_scheme).toBe('session_cookie');
    expect(Buffer.from(raw.rows[0]!.encrypted_payload).toString('utf8')).not.toContain('p4ss');
    const { fake, rt } = runtime({}, { dryRun: true });
    const out = await runAutomationLogin({
      runtime: rt,
      tenantId: ctx.tenantA,
      channel: 'poshmark',
    });
    expect(out.mode).toBe('dry_run');
    expect(JSON.stringify(out)).not.toContain('p4ss');
    const fills = fake.calls.filter((c) => c.path.endsWith('/fill'));
    expect(fills.some((c) => c.body?.['value'] === 'p4ss-w0rd-SECRET')).toBe(true);
    expect(fake.calls.filter((c) => c.path.endsWith('/click'))).toHaveLength(0);
  });

  it('refuses to log in without consent', async () => {
    const { rt } = runtime();
    await expect(
      runAutomationLogin({ runtime: rt, tenantId: ctx.tenantA, channel: 'poshmark' }),
    ).rejects.toThrow();
  });
});

describe('login challenge', () => {
  it('reports a challenge instead of verifying the session', async () => {
    await consent();
    await saveAutomationLogin({
      pool: ctx.pool,
      keyRing,
      tenantId: ctx.tenantA,
      channel: 'poshmark',
      username: 'seller@example.test',
      password: 'pw-123456',
    });
    const { rt } = runtime(
      {
        urlAfterClick: `${recipe.origin}/feed`,
        pages: {
          [`${recipe.origin}/feed`]: { content: `please solve this ${recipe.challengeMarkers[0]}` },
        },
      },
      { dryRun: false },
    );
    const out = await runAutomationLogin({
      runtime: rt,
      tenantId: ctx.tenantA,
      channel: 'poshmark',
    });
    expect(out).toMatchObject({ loggedIn: false, challenge: true });
    const next = await create(runtime({}, { dryRun: false }).rt);
    expect(next.reason).toBe('no_session');
  });
});

describe('probe', () => {
  it('needs no consent and no login, visits only public pages and reports status', async () => {
    const { fake, rt } = runtime({
      pages: { [`${recipe.origin}/`]: { status: 200, content: 'welcome' } },
    });
    const out = await runAutomationProbe({ runtime: rt, channel: 'poshmark' });
    expect(out.report.steps.length).toBeGreaterThan(0);
    expect(out.report.steps.every((s) => s.outcome === 'done')).toBe(true);
    expect(fake.calls.some((c) => /\/(fill|click|upload)$/.test(c.path))).toBe(false);
    expect(fake.calls.find((c) => c.path === '/v1/contexts')?.body).toMatchObject({
      namespace: expect.stringContaining('probe') as unknown,
    });
    expect(fake.openContexts.size).toBe(0);
  });
});
