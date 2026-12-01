import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deriveActionTokenSecret } from '#generic/actionToken.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { InMemoryMediaStorage } from '#inventory';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import { createOperatorApiApp, runWorkerTick } from '../src/worker.js';

const ACTION_SECRET = deriveActionTokenSecret(Buffer.alloc(32, 0x77));
const APP_URL = 'https://resale.homelab.tailnet';

describe('apps/worker — Full Operator API & Live Event Loop Integration', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('exercises intake, EXIF-stripped photo upload with cross-tenant RLS, cross-listing, tasks, offers, channels, and dashboard', async () => {
    const alerts = new InMemoryAlertSink();
    const mediaStorage = new InMemoryMediaStorage();
    const app = await createOperatorApiApp(ctx.pool, {
      loggerEnabled: false,
      actionTokenSecret: ACTION_SECRET,
      alertSink: alerts,
      appPublicUrl: APP_URL,
      mediaStorage,
    });

    const headersA = { 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' };
    const headersB = { 'x-tenant-id': ctx.tenantB, 'content-type': 'application/json' };

    try {
      // 1. Mobile intake: create item + list + patch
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

      // 2. Photo upload (EXIF stripped via Sharp) + cross-tenant RLS isolation on /api/media/:photoId
      const samplePng = await sharp({
        create: { width: 16, height: 16, channels: 3, background: { r: 30, g: 120, b: 200 } },
      })
        .png()
        .toBuffer();

      const photoRes = await app.inject({
        method: 'POST',
        url: `/api/items/${item.id}/photos`,
        headers: headersA,
        payload: { dataBase64: samplePng.toString('base64'), altTag: 'Front view' },
      });
      expect(photoRes.statusCode).toBe(201);
      const { photo } = photoRes.json<{ photo: { id: string; mime_type: string } }>();
      expect(photo.mime_type).toBe('image/png');

      const ownMedia = await app.inject({
        method: 'GET',
        url: `/api/media/${photo.id}`,
        headers: headersA,
      });
      expect(ownMedia.statusCode).toBe(200);
      expect(ownMedia.headers['content-type']).toBe('image/png');

      // Tenant B MUST receive 404 under FORCE RLS
      const crossMedia = await app.inject({
        method: 'GET',
        url: `/api/media/${photo.id}`,
        headers: headersB,
      });
      expect(crossMedia.statusCode).toBe(404);

      const detailRes = await app.inject({
        method: 'GET',
        url: `/api/items/${item.id}`,
        headers: headersA,
      });
      expect(detailRes.statusCode).toBe(200);
      expect(detailRes.json<{ photos: unknown[] }>().photos).toHaveLength(1);

      // Locations + catalog lookup validation
      const locRes = await app.inject({ method: 'GET', url: '/api/locations', headers: headersA });
      expect(locRes.statusCode).toBe(200);
      const badLookup = await app.inject({
        method: 'GET',
        url: '/api/catalog/lookup',
        headers: headersA,
      });
      expect(badLookup.statusCode).toBe(400);

      // 3. Cross-list to Tier-1 (ebay) + Tier-2 (fb_marketplace)
      const crossRes = await app.inject({
        method: 'POST',
        url: `/api/items/${item.id}/cross-list`,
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

      // 4. Channels list, automation consent toggle, and OAuth PKCE start
      const channelsRes = await app.inject({
        method: 'GET',
        url: '/api/channels',
        headers: headersA,
      });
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

      // 5. Mark sold + double-sale conflict detection & resolution
      const soldRes = await app.inject({
        method: 'POST',
        url: `/api/items/${item.id}/mark-sold`,
        headers: headersA,
        payload: {
          winningChannel: 'ebay',
          salePriceCents: 108000,
          saleDate: '2026-12-01',
          externalOrderRef: 'EBAY-ORD-1',
        },
      });
      expect(soldRes.statusCode).toBe(200);
      expect(soldRes.json()).toMatchObject({
        outcome: 'sold_and_fanned_out',
        assistedDelistTasks: 1,
      });

      const conflictTrigger = await app.inject({
        method: 'POST',
        url: `/api/items/${item.id}/mark-sold`,
        headers: headersA,
        payload: {
          winningChannel: 'reverb',
          salePriceCents: 109000,
          saleDate: '2026-12-01',
          externalOrderRef: 'REV-ORD-2',
        },
      });
      expect(conflictTrigger.statusCode).toBe(200);
      expect(conflictTrigger.json()).toMatchObject({ outcome: 'conflict_double_sale' });

      const conflictsRes = await app.inject({
        method: 'GET',
        url: '/api/conflicts?onlyOpen=true',
        headers: headersA,
      });
      const conflictId = conflictsRes.json<{ conflicts: Array<{ id: string }> }>().conflicts[0]!.id;

      const resolveRes = await app.inject({
        method: 'POST',
        url: `/api/conflicts/${conflictId}/resolve`,
        headers: headersA,
        payload: { resolutionNote: 'Refunded Reverb buyer immediately' },
      });
      expect(resolveRes.statusCode).toBe(200);

      // 6. Dashboard & reservations list
      const dashRes = await app.inject({
        method: 'GET',
        url: '/api/dashboard',
        headers: headersA,
      });
      expect(dashRes.statusCode).toBe(200);
      expect(dashRes.json()).toMatchObject({ openConflicts: 0, urgentDelistTasks: 1 });

      const resList = await app.inject({
        method: 'GET',
        url: '/api/reservations',
        headers: headersA,
      });
      expect(resList.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it('drains live inbound_webhooks (offer.received -> ntfy card -> accept) and outbox_events in workerTick', async () => {
    const alerts = new InMemoryAlertSink();
    const app = await createOperatorApiApp(ctx.pool, {
      loggerEnabled: false,
      actionTokenSecret: ACTION_SECRET,
      alertSink: alerts,
      appPublicUrl: APP_URL,
    });
    const headersA = { 'x-tenant-id': ctx.tenantA, 'content-type': 'application/json' };

    try {
      // Create listed item + active ebay channel listing + connection + inbound webhook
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
      const itemId = createRes.json<{ item: { id: string } }>().item.id;

      let listingId = '';
      await ctx.asTenant(ctx.tenantA, async (tx) => {
        const lRes = await tx.query<{ id: string }>(
          `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
           VALUES ($1, 'ebay', 'api', 'active') RETURNING id`,
          [itemId],
        );
        listingId = lRes.rows[0]!.id;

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
              channelListingId: listingId,
              externalThreadId: 'ebay-thr-1',
              buyerHandle: 'tone_hunter',
              buyerOfferCents: 22500,
              estimatedNetCents: 19500,
              buyerMessage: 'Would you take $225?',
            }),
          ],
        );
      });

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

      // Fetch offers inbox + AssistedDecisionCard, test floor rejection, then accept with 1-of-1 hold
      const offersRes = await app.inject({ method: 'GET', url: '/api/offers', headers: headersA });
      expect(offersRes.statusCode).toBe(200);
      const offerEntry = offersRes.json<{
        offers: Array<{
          thread: { id: string; version: number };
          decisionCard: { recommendedAction: string };
        }>;
      }>().offers[0]!;
      expect(offerEntry.decisionCard).toBeDefined();

      const offerDetail = await app.inject({
        method: 'GET',
        url: `/api/offers/${offerEntry.thread.id}`,
        headers: headersA,
      });
      expect(offerDetail.statusCode).toBe(200);

      // Counter below floor rejected cleanly with 400
      const lowCounter = await app.inject({
        method: 'POST',
        url: `/api/offers/${offerEntry.thread.id}/respond`,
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
        url: `/api/offers/${offerEntry.thread.id}/respond`,
        headers: headersA,
        payload: { expectedVersion: offerEntry.thread.version, decision: 'accept' },
      });
      expect(acceptRes.statusCode).toBe(200);
      expect(acceptRes.json<{ reservationId: string }>().reservationId).toBeDefined();
    } finally {
      await app.close();
    }
  });
});
