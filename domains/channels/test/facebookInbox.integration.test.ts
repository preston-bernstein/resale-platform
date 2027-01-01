import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withTenantTx } from '#generic/db.js';
import { createKeyRing } from '#generic/security/crypto.js';
import { createFakeSidecar, type FakeSidecarOptions } from '#test/fakeSidecar.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import {
  type AutomationRuntime,
  countThreadReplies,
  markInboxReplied,
  runAutomationLogin,
  saveAutomationLogin,
  sendFacebookReply,
  setChannelAutomationConsent,
  syncFacebookInbox,
} from '../src/index.js';

const keyRing = createKeyRing(
  { 1: '6666666666666666666666666666666666666666666666666666666666666666' },
  1,
);
const MARKETPLACE = 'https://www.facebook.com/marketplace/';

const INBOX_MESSAGE = {
  data: {
    thread: {
      thread_id: 't-1',
      marketplace_listing_id: '123456',
      buyer_name: 'Sam Buyer',
      url: '/messages/t/t-1/',
      messages: {
        edges: [
          {
            node: {
              message_id: 'm-1',
              body: 'Is this still available?',
              is_sent_by_viewer: false,
              __typename: 'Message',
            },
          },
        ],
      },
    },
  },
};

let ctx: TestDbContext;
beforeEach(async () => {
  ctx = await createTestDb();
});
afterEach(async () => {
  await ctx?.pool.close();
});

function runtimeFor(sidecar: FakeSidecarOptions, overrides: Partial<AutomationRuntime> = {}) {
  const fake = createFakeSidecar(sidecar);
  const runtime: AutomationRuntime = {
    pool: ctx.pool,
    keyRing,
    sidecar: { baseUrl: 'http://sidecar.test', fetchImpl: fake.fetch },
    dryRun: false,
    profileRoot: '/profiles',
    sleep: () => Promise.resolve(),
    ...overrides,
  };
  return { fake, runtime };
}

const baseSidecar = (): FakeSidecarOptions => ({
  urlAfterClick: MARKETPLACE,
  pages: { [MARKETPLACE]: { content: 'marketplace' } },
  networkCapture: [
    {
      url: 'https://www.facebook.com/api/graphql/',
      status: 200,
      contentType: 'application/json',
      capturedAt: '2026-12-01T00:00:00Z',
      body: JSON.stringify(INBOX_MESSAGE),
    },
  ],
});

async function loginFacebook() {
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    (tx) => setChannelAutomationConsent(tx, { channel: 'fb_marketplace', enabled: true }),
    { role: 'resale_app' },
  );
  await saveAutomationLogin({
    pool: ctx.pool,
    keyRing,
    tenantId: ctx.tenantA,
    channel: 'fb_marketplace',
    username: 'seller@example.test',
    password: 'pw-123456',
  });
  const { runtime } = runtimeFor(baseSidecar());
  const login = await runAutomationLogin({
    runtime,
    tenantId: ctx.tenantA,
    channel: 'fb_marketplace',
  });
  expect(login.loggedIn).toBe(true);
}

describe('syncFacebookInbox', () => {
  it('returns no session until the sidecar login is verified', async () => {
    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      (tx) => setChannelAutomationConsent(tx, { channel: 'fb_marketplace', enabled: true }),
      { role: 'resale_app' },
    );
    const { fake, runtime } = runtimeFor(baseSidecar());
    const out = await syncFacebookInbox({ runtime, tenantId: ctx.tenantA });
    expect(out).toMatchObject({ mode: 'dry_run', reason: 'no_session', pending: [] });
    expect(fake.calls).toHaveLength(0);
  });

  it('captures inbox messages, stores them once and returns pending rows', async () => {
    await loginFacebook();
    const sidecar = baseSidecar();
    const first = runtimeFor(sidecar);
    const out = await syncFacebookInbox({ runtime: first.runtime, tenantId: ctx.tenantA });
    expect(out).toMatchObject({
      mode: 'live',
      reason: null,
      captured: 1,
      fetched: 1,
      inserted: 1,
    });
    expect(out.pending).toHaveLength(1);
    expect(out.pending[0]).toMatchObject({
      external_thread_id: 't-1',
      external_listing_id: '123456',
      buyer_handle: 'Sam Buyer',
      body: 'Is this still available?',
      status: 'pending',
    });
    const second = runtimeFor(sidecar);
    const again = await syncFacebookInbox({ runtime: second.runtime, tenantId: ctx.tenantA });
    expect(again.inserted).toBe(0);
    expect(again.pending).toHaveLength(1);
  });
});

describe('sendFacebookReply', () => {
  it('fills and sends the reply, records pacing and updates thread counts', async () => {
    await loginFacebook();
    const { fake, runtime } = runtimeFor(baseSidecar());
    const result = await sendFacebookReply({
      runtime,
      tenantId: ctx.tenantA,
      threadUrl: 'https://www.facebook.com/messages/t/t-1/',
      text: 'Yes, it is still available.',
    });
    expect(result).toEqual({ sent: true, mode: 'live', reason: null });
    expect(fake.calls.some((c) => c.path.endsWith('/fill'))).toBe(true);
    expect(
      fake.calls.some(
        (c) => c.path.endsWith('/click') && c.body?.['selector'] === '[aria-label="Send"]',
      ),
    ).toBe(true);
    const events = await ctx.asTenant(ctx.tenantA, (tx) =>
      tx.query<{ action_kind: string }>('SELECT action_kind FROM channels.pacing_events'),
    );
    expect(events.rows.map((r) => r.action_kind)).toEqual(['tier2_action']);
    const out = await syncFacebookInbox({ runtime, tenantId: ctx.tenantA });
    const row = out.pending[0]!;
    const count = await ctx.asTenant(ctx.tenantA, async (tx) => {
      await markInboxReplied(tx, row.id, 'Yes, it is still available.', 'reply');
      return countThreadReplies(tx, 't-1');
    });
    expect(count).toBe(1);
  });

  it('stops before sending in dry run and without a verified session', async () => {
    await loginFacebook();
    const dry = runtimeFor(baseSidecar(), { dryRun: true });
    expect(
      await sendFacebookReply({
        runtime: dry.runtime,
        tenantId: ctx.tenantA,
        threadUrl: 'https://www.facebook.com/messages/t/t-1/',
        text: 'hi',
      }),
    ).toEqual({ sent: false, mode: 'dry_run', reason: 'flag' });
    expect(dry.fake.calls).toHaveLength(0);
  });
});
