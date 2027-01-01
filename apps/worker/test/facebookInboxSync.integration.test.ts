import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  type AutomationRuntime,
  runAutomationLogin,
  saveAutomationLogin,
  setChannelAutomationConsent,
} from '#channels';
import { withTenantTx } from '#generic/db.js';
import { createKeyRing } from '#generic/security/crypto.js';
import { createFakeSidecar, type FakeSidecarOptions } from '#test/fakeSidecar.js';
import { createTestDb, insertTestItem, type TestDbContext } from '#test/pgTestDb.js';
import { runFacebookInboxSync } from '../src/facebookInboxSync.js';

const keyRing = createKeyRing(
  { 1: '7777777777777777777777777777777777777777777777777777777777777777' },
  1,
);
const MARKETPLACE = 'https://www.facebook.com/marketplace/';

let ctx: TestDbContext;
beforeEach(async () => {
  ctx = await createTestDb();
});
afterEach(async () => {
  await ctx?.pool.close();
});

function runtimeFor(sidecar: FakeSidecarOptions, dryRun = false) {
  const fake = createFakeSidecar(sidecar);
  const runtime: AutomationRuntime = {
    pool: ctx.pool,
    keyRing,
    sidecar: { baseUrl: 'http://sidecar.test', fetchImpl: fake.fetch },
    dryRun,
    profileRoot: '/profiles',
    sleep: () => Promise.resolve(),
  };
  return { fake, runtime };
}

function inboxBody(threadId: string, messageId: string, text: string, viewerSent = false) {
  return JSON.stringify({
    data: {
      thread: {
        thread_id: threadId,
        marketplace_listing_id: '123456',
        buyer_name: 'Sam Buyer',
        url: `/messages/t/${threadId}/`,
        messages: {
          edges: [
            {
              node: {
                message_id: messageId,
                body: text,
                is_sent_by_viewer: viewerSent,
                __typename: 'Message',
              },
            },
          ],
        },
      },
    },
  });
}

async function seedListingAndSession() {
  let itemId = '';
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      await setChannelAutomationConsent(tx, { channel: 'fb_marketplace', enabled: true });
      itemId = await insertTestItem(tx, {
        title: 'Blue Jacket',
        status: 'Listed',
        listingPriceCents: 10000,
        floorPriceCents: 8000,
        autoAcceptPriceCents: 9000,
      });
      await tx.query(
        `INSERT INTO listings.channel_listings
           (item_id, channel, execution_mode, status, external_listing_id, external_url)
         VALUES ($1, 'fb_marketplace', 'automated', 'active', '123456', $2)`,
        [itemId, 'https://www.facebook.com/marketplace/item/123456/'],
      );
    },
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
  const login = runtimeFor({
    urlAfterClick: MARKETPLACE,
    pages: { [MARKETPLACE]: { content: 'marketplace' } },
  });
  const outcome = await runAutomationLogin({
    runtime: login.runtime,
    tenantId: ctx.tenantA,
    channel: 'fb_marketplace',
  });
  expect(outcome.loggedIn).toBe(true);
  return itemId;
}

it('replies deterministically to an availability question', async () => {
  await seedListingAndSession();
  const { runtime } = runtimeFor({
    networkCapture: [
      {
        url: 'https://www.facebook.com/api/graphql/',
        status: 200,
        contentType: 'application/json',
        capturedAt: '2026-12-01T00:00:00Z',
        body: inboxBody('t-1', 'm-1', 'Is this still available?'),
      },
    ],
  });
  const summary = await runFacebookInboxSync({ runtime, tenantId: ctx.tenantA });
  expect(summary).toMatchObject({
    mode: 'live',
    fetched: 1,
    inserted: 1,
    replied: 1,
    needsReview: 0,
  });
  const rows = await ctx.asTenant(ctx.tenantA, (tx) =>
    tx.query<{ status: string; reply_body: string | null }>(
      'SELECT status, reply_body FROM channels.facebook_inbox_messages',
    ),
  );
  expect(rows.rows[0]?.status).toBe('replied');
  expect(rows.rows[0]?.reply_body).toContain('still available');
});

it('accepts an offer at auto-accept, records the thread and reserves the item', async () => {
  const itemId = await seedListingAndSession();
  const { runtime } = runtimeFor({
    networkCapture: [
      {
        url: 'https://www.facebook.com/api/graphql/',
        status: 200,
        contentType: 'application/json',
        capturedAt: '2026-12-01T00:00:00Z',
        body: inboxBody('t-2', 'm-2', 'Would you take $90?'),
      },
    ],
  });
  const summary = await runFacebookInboxSync({ runtime, tenantId: ctx.tenantA });
  expect(summary).toMatchObject({ replied: 1, needsReview: 0 });
  const state = await ctx.asTenant(ctx.tenantA, async (tx) => {
    const item = await tx.query<{ status: string }>(
      'SELECT status FROM inventory.items WHERE id = $1',
      [itemId],
    );
    const thread = await tx.query<{ status: string }>(
      'SELECT status FROM negotiation.threads WHERE external_thread_id = $1',
      ['t-2'],
    );
    const reservation = await tx.query<{ status: string }>(
      'SELECT status FROM negotiation.reservations WHERE item_id = $1',
      [itemId],
    );
    return {
      item: item.rows[0]?.status,
      thread: thread.rows[0]?.status,
      reservation: reservation.rows[0]?.status,
    };
  });
  expect(state).toEqual({
    item: 'Sale Pending',
    thread: 'accepted',
    reservation: 'active',
  });
});

it('escalates risky messages to manual review without sending', async () => {
  await seedListingAndSession();
  const { fake, runtime } = runtimeFor({
    networkCapture: [
      {
        url: 'https://www.facebook.com/api/graphql/',
        status: 200,
        contentType: 'application/json',
        capturedAt: '2026-12-01T00:00:00Z',
        body: inboxBody('t-3', 'm-3', 'Can you do Venmo?'),
      },
    ],
  });
  const summary = await runFacebookInboxSync({ runtime, tenantId: ctx.tenantA });
  expect(summary).toMatchObject({ replied: 0, needsReview: 1 });
  expect(fake.calls.some((c) => c.path.endsWith('/fill'))).toBe(false);
  const rows = await ctx.asTenant(ctx.tenantA, (tx) =>
    tx.query<{ status: string; policy_action: string | null }>(
      'SELECT status, policy_action FROM channels.facebook_inbox_messages',
    ),
  );
  expect(rows.rows[0]).toEqual({ status: 'needs_review', policy_action: 'manual_review' });
});

it('marks unmatched listing ids for review', async () => {
  await seedListingAndSession();
  const bad = JSON.parse(inboxBody('t-4', 'm-4', 'Is this available?')) as {
    data: { thread: { marketplace_listing_id: string } };
  };
  bad.data.thread.marketplace_listing_id = '999999';
  const { runtime } = runtimeFor({
    networkCapture: [
      {
        url: 'https://www.facebook.com/api/graphql/',
        status: 200,
        contentType: 'application/json',
        capturedAt: '2026-12-01T00:00:00Z',
        body: JSON.stringify(bad),
      },
    ],
  });
  const summary = await runFacebookInboxSync({ runtime, tenantId: ctx.tenantA });
  expect(summary).toMatchObject({ replied: 0, needsReview: 1 });
  const rows = await ctx.asTenant(ctx.tenantA, (tx) =>
    tx.query<{ policy_action: string | null }>(
      'SELECT policy_action FROM channels.facebook_inbox_messages',
    ),
  );
  expect(rows.rows[0]?.policy_action).toBe('unmatched_listing');
});
