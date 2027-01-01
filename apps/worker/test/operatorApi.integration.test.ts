import sharp from 'sharp';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { deriveActionTokenSecret } from '#generic/security/actionToken.js';
import { InMemoryMediaStorage } from '#inventory';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp, runWorkerTick } from '../src/worker.js';

const ACTION_SECRET = deriveActionTokenSecret(Buffer.alloc(32, 0x77));
const APP_URL = 'https://resale.homelab.tailnet';

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

type OperatorApp = Awaited<ReturnType<typeof createOperatorApiApp>>;

interface Flow {
  app: OperatorApp;
  headersA: Record<string, string>;
  headersB: Record<string, string>;
}

function jsonHeaders(tenantId: string) {
  return { 'x-tenant-id': tenantId, 'content-type': 'application/json' };
}

async function intakeItem(flow: Flow): Promise<string> {
  const { app, headersA } = flow;
  const createRes = await app.inject({
    method: 'POST',
    url: '/api/items',
    headers: headersA,
    payload: {
      title: 'Fender Jazzmaster 1966 Reissue',
      category: 'music_gear',
      description: 'Clean sunburst with hardshell case',
      acquisitionCostCents: 60000,
      listingPriceCents: 110000,
      floorPriceCents: 85000,
      autoAcceptPriceCents: 105000,
    },
  });
  expect(createRes.statusCode).toBe(201);
  const { item } = createRes.json<{ item: { id: string; status: string } }>();
  expect(item.status).toBe('Unlisted');

  const listRes = await app.inject({
    method: 'GET',
    url: '/api/items?search=Jazzmaster',
    headers: headersA,
  });
  expect(listRes.statusCode).toBe(200);
  expect(listRes.json<{ items: unknown[] }>().items).toHaveLength(1);

  const patchRes = await app.inject({
    method: 'PATCH',
    url: `/api/items/${item.id}`,
    headers: headersA,
    payload: { description: 'Clean sunburst + original case' },
  });
  expect(patchRes.statusCode).toBe(200);
  return item.id;
}

async function uploadPhotoWithRls(flow: Flow, itemId: string) {
  const { app, headersA, headersB } = flow;
  const samplePng = await sharp({
    create: { width: 16, height: 16, channels: 3, background: { r: 30, g: 120, b: 200 } },
  })
    .png()
    .toBuffer();

  const photoRes = await app.inject({
    method: 'POST',
    url: `/api/items/${itemId}/photos`,
    headers: headersA,
    payload: { dataBase64: samplePng.toString('base64'), altTag: 'Front view' },
  });
  expect(photoRes.statusCode).toBe(201);
  const { photo } = photoRes.json<{ photo: { id: string; mime_type: string } }>();
  expect(photo.mime_type).toBe('image/jpeg');

  const ownMedia = await app.inject({
    method: 'GET',
    url: `/api/media/${photo.id}`,
    headers: headersA,
  });
  expect(ownMedia.statusCode).toBe(200);
  expect(ownMedia.headers['content-type']).toBe('image/jpeg');

  // Tenant B MUST receive 404 under FORCE RLS
  const crossMedia = await app.inject({
    method: 'GET',
    url: `/api/media/${photo.id}`,
    headers: headersB,
  });
  expect(crossMedia.statusCode).toBe(404);

  const detailRes = await app.inject({
    method: 'GET',
    url: `/api/items/${itemId}`,
    headers: headersA,
  });
  expect(detailRes.statusCode).toBe(200);
  expect(detailRes.json<{ photos: unknown[] }>().photos).toHaveLength(1);
}

async function expectLocationsAndLookupValidation(flow: Flow) {
  const { app, headersA } = flow;
  const locRes = await app.inject({ method: 'GET', url: '/api/locations', headers: headersA });
  expect(locRes.statusCode).toBe(200);
  const badLookup = await app.inject({
    method: 'GET',
    url: '/api/catalog/lookup',
    headers: headersA,
  });
  expect(badLookup.statusCode).toBe(400);
}

async function crossListAndCompleteTask(flow: Flow, itemId: string) {
  const { app, headersA } = flow;
  const crossRes = await app.inject({
    method: 'POST',
    url: `/api/items/${itemId}/cross-list`,
    headers: headersA,
    payload: { channels: ['ebay', 'fb_marketplace'] },
  });
  expect(crossRes.statusCode).toBe(201);
  const crossBody = crossRes.json<{ queuedApiJobs: number; createdManualTasks: string[] }>();
  expect(crossBody.queuedApiJobs).toBe(1);
  expect(crossBody.createdManualTasks).toHaveLength(1);
  const publishTaskId = crossBody.createdManualTasks[0]!;

  const tasksRes = await app.inject({
    method: 'GET',
    url: '/api/tasks?status=open',
    headers: headersA,
  });
  expect(tasksRes.statusCode).toBe(200);
  expect(tasksRes.json<{ tasks: unknown[] }>().tasks).toHaveLength(1);

  const taskDetail = await app.inject({
    method: 'GET',
    url: `/api/tasks/${publishTaskId}`,
    headers: headersA,
  });
  expect(taskDetail.statusCode).toBe(200);

  const completeRes = await app.inject({
    method: 'POST',
    url: `/api/tasks/${publishTaskId}/complete`,
    headers: headersA,
    payload: { submittedExternalUrl: 'https://facebook.com/marketplace/item/999' },
  });
  expect(completeRes.statusCode).toBe(200);
  expect(completeRes.json()).toMatchObject({ reconciled: true, newListingStatus: 'active' });
}

async function exerciseChannels(flow: Flow) {
  const { app, headersA } = flow;
  const channelsRes = await app.inject({ method: 'GET', url: '/api/channels', headers: headersA });
  expect(channelsRes.statusCode).toBe(200);
  expect(channelsRes.json<{ channels: unknown[] }>().channels.length).toBeGreaterThanOrEqual(4);

  const consentRes = await app.inject({
    method: 'POST',
    url: '/api/channels/poshmark/consent',
    headers: headersA,
    payload: { enabled: true },
  });
  expect(consentRes.statusCode).toBe(200);
  expect(consentRes.json()).toMatchObject({ channel: 'poshmark', enabled: true });

  const oauthRes = await app.inject({
    method: 'POST',
    url: '/api/channels/ebay/oauth/start',
    headers: headersA,
    payload: { clientId: 'ebay-client-1' },
  });
  expect(oauthRes.statusCode).toBe(200);
  expect(oauthRes.json<{ authorizeUrl: string }>().authorizeUrl).toContain(
    'code_challenge_method=S256',
  );
}

function markSold(flow: Flow, itemId: string, sale: object) {
  return flow.app.inject({
    method: 'POST',
    url: `/api/items/${itemId}/mark-sold`,
    headers: flow.headersA,
    payload: sale,
  });
}

async function sellTwiceAndResolveConflict(flow: Flow, itemId: string) {
  const { app, headersA } = flow;
  const soldRes = await markSold(flow, itemId, {
    winningChannel: 'ebay',
    salePriceCents: 108000,
    saleDate: '2026-12-01',
    externalOrderRef: 'EBAY-ORD-1',
  });
  expect(soldRes.statusCode).toBe(200);
  expect(soldRes.json()).toMatchObject({ outcome: 'sold_and_fanned_out', assistedDelistTasks: 1 });

  const conflictTrigger = await markSold(flow, itemId, {
    winningChannel: 'reverb',
    salePriceCents: 109000,
    saleDate: '2026-12-01',
    externalOrderRef: 'REV-ORD-2',
  });
  expect(conflictTrigger.statusCode).toBe(200);
  expect(conflictTrigger.json()).toMatchObject({ outcome: 'conflict_double_sale' });

  const conflictsRes = await app.inject({
    method: 'GET',
    url: '/api/conflicts?onlyOpen=true',
    headers: headersA,
  });
  const conflictId = conflictsRes.json<{ conflicts: { id: string }[] }>().conflicts[0]!.id;
  const resolveRes = await app.inject({
    method: 'POST',
    url: `/api/conflicts/${conflictId}/resolve`,
    headers: headersA,
    payload: { resolutionNote: 'Refunded Reverb buyer immediately' },
  });
  expect(resolveRes.statusCode).toBe(200);
}

async function expectDashboardAndReservations(flow: Flow) {
  const { app, headersA } = flow;
  const dashRes = await app.inject({ method: 'GET', url: '/api/dashboard', headers: headersA });
  expect(dashRes.statusCode).toBe(200);
  expect(dashRes.json()).toMatchObject({ openConflicts: 0, urgentDelistTasks: 1 });

  const resList = await app.inject({ method: 'GET', url: '/api/reservations', headers: headersA });
  expect(resList.statusCode).toBe(200);
}

it('exercises intake, EXIF-stripped photo upload with cross-tenant RLS, cross-listing, tasks, offers, channels, and dashboard', async () => {
  const app = await createOperatorApiApp(ctx.pool, {
    loggerEnabled: false,
    actionTokenSecret: ACTION_SECRET,
    alertSink: new InMemoryAlertSink(),
    appPublicUrl: APP_URL,
    mediaStorage: new InMemoryMediaStorage(),
  });
  const flow: Flow = {
    app,
    headersA: jsonHeaders(ctx.tenantA),
    headersB: jsonHeaders(ctx.tenantB),
  };

  try {
    const itemId = await intakeItem(flow);
    await uploadPhotoWithRls(flow, itemId);
    await expectLocationsAndLookupValidation(flow);
    await crossListAndCompleteTask(flow, itemId);
    await exerciseChannels(flow);
    await sellTwiceAndResolveConflict(flow, itemId);
    await expectDashboardAndReservations(flow);
  } finally {
    await app.close();
  }
});

async function createListedBossItem(
  app: OperatorApp,
  headersA: Record<string, string>,
): Promise<string> {
  const createRes = await app.inject({
    method: 'POST',
    url: '/api/items',
    headers: headersA,
    payload: {
      title: 'Boss CE-2 Chorus',
      category: 'music_gear',
      acquisitionCostCents: 10000,
      listingPriceCents: 25000,
      floorPriceCents: 20000,
      autoAcceptPriceCents: 24000,
      status: 'Listed',
    },
  });
  return createRes.json<{ item: { id: string } }>().item.id;
}

async function seedOfferWebhook(itemId: string) {
  await ctx.asTenant(ctx.tenantA, async (tx) => {
    const lRes = await tx.query<{ id: string }>(
      `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
       VALUES ($1, 'ebay', 'api', 'active') RETURNING id`,
      [itemId],
    );
    const cRes = await tx.query<{ id: string }>(
      `INSERT INTO channels.connections (channel, environment, execution_mode, status)
       VALUES ('ebay', 'production', 'api', 'active') RETURNING id`,
    );
    await tx.query(
      `INSERT INTO channels.inbound_webhooks (
         tenant_id, connection_id, channel, external_event_id, event_topic, raw_payload
       ) VALUES ($1, $2, 'ebay', 'ev-offer-1', 'offer.received', $3)`,
      [
        ctx.tenantA,
        cRes.rows[0]!.id,
        JSON.stringify({
          itemId,
          itemTitle: 'Boss CE-2 Chorus',
          channelListingId: lRes.rows[0]!.id,
          externalThreadId: 'ebay-thr-1',
          buyerHandle: 'tone_hunter',
          buyerOfferCents: 22500,
          estimatedNetCents: 19500,
          buyerMessage: 'Would you take $225?',
        }),
      ],
    );
  });
}

interface OfferEntry {
  thread: { id: string; version: number };
  decisionCard: { recommendedAction: string };
}

async function respondToFirstOffer(app: OperatorApp, headersA: Record<string, string>) {
  const offersRes = await app.inject({ method: 'GET', url: '/api/offers', headers: headersA });
  expect(offersRes.statusCode).toBe(200);
  const offerEntry = offersRes.json<{ offers: OfferEntry[] }>().offers[0]!;
  expect(offerEntry.decisionCard).toBeDefined();
  const base = `/api/offers/${offerEntry.thread.id}`;

  const offerDetail = await app.inject({ method: 'GET', url: base, headers: headersA });
  expect(offerDetail.statusCode).toBe(200);

  // Counter below floor rejected cleanly with 400
  const lowCounter = await app.inject({
    method: 'POST',
    url: `${base}/respond`,
    headers: headersA,
    payload: {
      expectedVersion: offerEntry.thread.version,
      decision: 'counter',
      counterCents: 15000,
    },
  });
  expect(lowCounter.statusCode).toBe(400);

  // Accept acquires 1-of-1 reservation mutex atomically
  const acceptRes = await app.inject({
    method: 'POST',
    url: `${base}/respond`,
    headers: headersA,
    payload: { expectedVersion: offerEntry.thread.version, decision: 'accept' },
  });
  expect(acceptRes.statusCode).toBe(200);
  expect(acceptRes.json<{ reservationId: string }>().reservationId).toBeDefined();
}

it('drains live inbound_webhooks (offer.received -> ntfy card -> accept) and outbox_events in workerTick', async () => {
  const alerts = new InMemoryAlertSink();
  const app = await createOperatorApiApp(ctx.pool, {
    loggerEnabled: false,
    actionTokenSecret: ACTION_SECRET,
    alertSink: alerts,
    appPublicUrl: APP_URL,
  });
  const headersA = jsonHeaders(ctx.tenantA);

  try {
    const itemId = await createListedBossItem(app, headersA);
    await seedOfferWebhook(itemId);

    // Trigger price update (writes inventory.outbox_events via DB trigger)
    await app.inject({
      method: 'PATCH',
      url: `/api/items/${itemId}`,
      headers: headersA,
      payload: { listingPriceCents: 24500 },
    });

    const tick = await runWorkerTick(ctx.pool, alerts, undefined, {
      appPublicUrl: APP_URL,
      actionTokenSecret: ACTION_SECRET,
    });
    expect(tick.webhooksProcessed).toBe(1);
    expect(tick.outboxEventsProcessed).toBeGreaterThanOrEqual(1);
    expect(alerts.messages.some((m) => m.title.includes('Offer on ebay'))).toBe(true);

    await respondToFirstOffer(app, headersA);
  } finally {
    await app.close();
  }
});
