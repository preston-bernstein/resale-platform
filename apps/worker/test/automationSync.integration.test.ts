import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
import { executeAutomatedListingJob } from '../src/automationSync.js';

const keyRing = createKeyRing(
  { 1: '8888888888888888888888888888888888888888888888888888888888888888' },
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
    photos: {
      put: () => Promise.resolve({ sizeBytes: 0 }),
      get: () => Promise.resolve(Buffer.from('jpeg')),
      delete: () => Promise.resolve(),
    },
  };
  return { fake, runtime };
}

async function seedListingAndSession() {
  let listingId = '';
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      await setChannelAutomationConsent(tx, { channel: 'fb_marketplace', enabled: true });
      const itemId = await insertTestItem(tx, {
        title: 'Blue Jacket',
        status: 'Listed',
        listingPriceCents: 10000,
        floorPriceCents: 8000,
        autoAcceptPriceCents: 9000,
      });
      const res = await tx.query<{ id: string }>(
        `INSERT INTO listings.channel_listings
           (item_id, channel, execution_mode, status, external_listing_id, external_url)
         VALUES ($1, 'fb_marketplace', 'automated', 'queued', '123456', $2)
         RETURNING id`,
        [itemId, 'https://www.facebook.com/marketplace/item/123456/'],
      );
      listingId = res.rows[0]!.id;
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
  return listingId;
}

describe('executeAutomatedListingJob', () => {
  it('runs a delist job through the sidecar and marks the listing delisted', async () => {
    const listingId = await seedListingAndSession();
    const { fake, runtime } = runtimeFor({
      urlAfterClick: 'https://www.facebook.com/marketplace/item/123456/',
    });
    await executeAutomatedListingJob({
      runtime,
      tenantId: ctx.tenantA,
      channelListingId: listingId,
      jobType: 'delist',
    });
    expect(fake.calls.some((c) => c.path.endsWith('/click'))).toBe(true);
    const row = await ctx.asTenant(ctx.tenantA, (tx) =>
      tx.query<{ status: string; last_error: string | null }>(
        'SELECT status, last_error FROM listings.channel_listings WHERE id = $1',
        [listingId],
      ),
    );
    expect(row.rows[0]).toMatchObject({ status: 'delisted', last_error: null });
  });

  it('records a dry-run deferral instead of changing the listing status', async () => {
    const listingId = await seedListingAndSession();
    const { runtime } = runtimeFor({}, true);
    await executeAutomatedListingJob({
      runtime,
      tenantId: ctx.tenantA,
      channelListingId: listingId,
      jobType: 'reconcile',
    });
    const row = await ctx.asTenant(ctx.tenantA, (tx) =>
      tx.query<{ status: string; last_error: string | null }>(
        'SELECT status, last_error FROM listings.channel_listings WHERE id = $1',
        [listingId],
      ),
    );
    expect(row.rows[0]?.status).toBe('queued');
    expect(row.rows[0]?.last_error).toContain('dry run');
  });
});
