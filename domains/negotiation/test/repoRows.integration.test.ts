import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { createTestDb, type TestDbContext } from '#test/pgTestDb.js';
import {
  asDispatcher,
  insertRow,
  probesWithoutRows,
  type RowProbes,
  rowQueryNames,
} from '#test/rowProbe.js';
import * as localChat from '../src/repo/localChatRepo.js';
import * as events from '../src/repo/offerEventRepo.js';
import * as operator from '../src/repo/operatorOfferRepo.js';
import * as outbound from '../src/repo/outboundOfferRepo.js';
import * as reservations from '../src/repo/reservationRepo.js';
import * as rules from '../src/repo/ruleRepo.js';
import * as threads from '../src/repo/threadRepo.js';

const REPO_DIR = fileURLToPath(new URL('../src/repo', import.meta.url));

async function seedListing(tx: DbClient, full: boolean) {
  const locationId = full
    ? await insertRow(tx, 'inventory.locations', { code: 'A1', label: 'Shelf', notes: 'n' })
    : null;
  const itemId = await insertRow(tx, 'inventory.items', {
    title: 'Blue Jacket',
    category: 'clothing',
    status: 'Listed',
    listing_price_cents: 4500,
    ...(full
      ? {
          internal_sku: 'SKU-1',
          description: 'd',
          location_id: locationId,
          floor_price_cents: 3000,
          auto_accept_price_cents: 4000,
          sale_price_cents: 4200,
          sale_platform: 'ebay',
          sale_date: '2030-01-02',
        }
      : {}),
  });
  const listingId = await insertRow(tx, 'listings.channel_listings', {
    item_id: itemId,
    channel: 'ebay',
    execution_mode: 'api',
    status: 'active',
    ...(full ? { external_listing_id: 'x1', external_url: 'https://e.test/x1' } : {}),
  });
  return { itemId, listingId };
}

async function seedRulesAndOutbound(tx: DbClient, listingId: string, full: boolean) {
  await insertRow(tx, 'negotiation.native_rule_sync', {
    channel_listing_id: listingId,
    desired_offers_enabled: true,
    ...(full
      ? {
          applied_rules_json: JSON.stringify({
            offersEnabled: true,
            autoAcceptCents: 1,
            autoDeclineCents: null,
            maxDiscountPct: 5,
          }),
        }
      : {}),
  });
  for (const channel of ['poshmark', 'ebay']) {
    await insertRow(tx, 'negotiation.outbound_offers', {
      channel_listing_id: listingId,
      channel,
      offered_price_cents: 100,
      status: 'sent',
      sent_at: new Date().toISOString(),
      expires_at: '2030-01-01T00:00:00Z',
    });
  }
}

async function seed(tx: DbClient, _tenant: string, full: boolean) {
  const { itemId, listingId } = await seedListing(tx, full);
  const thread = { item_id: itemId, channel_listing_id: listingId, channel: 'ebay' };
  const threadId = await insertRow(tx, 'negotiation.threads', {
    ...thread,
    external_thread_id: 'th-1',
    binding_mode: 'non_binding',
    ...(full
      ? {
          latest_buyer_offer_cents: 100,
          latest_seller_counter_cents: 200,
          expires_at: '2030-01-01T00:00:00Z',
        }
      : {}),
  });
  await insertRow(tx, 'negotiation.offer_events', {
    thread_id: threadId,
    idempotency_key: 'e1',
    actor: 'buyer',
    event_type: 'offer_submitted',
    ...(full ? { amount_cents: 100, buyer_message: 'hi', policy_rationale: 'r' } : {}),
  });
  const reservationId = await insertRow(tx, 'negotiation.reservations', {
    item_id: itemId,
    channel: 'ebay',
    kind: 'local_pickup',
    expires_at: '2000-01-01T00:00:00Z',
    ...(full ? { thread_id: threadId, agreed_price_cents: 100, buyer_label: 'b' } : {}),
  });
  await seedRulesAndOutbound(tx, listingId, full);
  return { itemId, listingId, threadId, reservationId };
}

const offerProbes = (ids: Awaited<ReturnType<typeof seed>>): RowProbes => {
  const { itemId, listingId, threadId, reservationId } = ids;
  const offer = {
    channelListingId: listingId,
    channel: 'ebay' as const,
    offeredPriceCents: 1,
    shippingDiscountCents: 0,
    discountBps: 0,
    externalOfferId: null,
    status: 'suggested' as const,
    expiresAtIso: null,
    sentAtIso: null,
  };
  return {
    findOfferEventThreadId: (tx) => events.findOfferEventThreadId(tx, 'e1'),
    listOfferThreadRows: (tx) => operator.listOfferThreadRows(tx, false),
    findOfferThreadDetailRow: (tx) => operator.findOfferThreadDetailRow(tx, threadId),
    listOfferEventsForThread: (tx) => operator.listOfferEventsForThread(tx, threadId),
    listReservationRows: (tx) => operator.listReservationRows(tx),
    queryNegotiationDashboardCounts: (tx) => operator.queryNegotiationDashboardCounts(tx),
    findPoshmarkMinOtlLast90Days: (tx) => outbound.findPoshmarkMinOtlLast90Days(tx, listingId),
    hasActiveEbayWatcherOffer: (tx) => outbound.hasActiveEbayWatcherOffer(tx, listingId),
    insertOutboundOfferRow: (tx) => outbound.insertOutboundOfferRow(tx, offer),
    insertActiveReservationRow: async (tx) => {
      await reservations.releaseActiveReservationRow(tx, reservationId, 'released');
      return reservations.insertActiveReservationRow(tx, {
        itemId,
        channel: 'ebay',
        kind: 'local_pickup',
        agreedPriceCents: 1,
        expiresAt: new Date('2030-01-01T00:00:00Z'),
      });
    },
    releaseActiveReservationRow: (tx) =>
      reservations.releaseActiveReservationRow(tx, reservationId, 'released'),
    listExpiredActiveReservations: (tx) =>
      asDispatcher(tx, () => reservations.listExpiredActiveReservations(tx)),
  };
};

const threadProbes = (ids: Awaited<ReturnType<typeof seed>>): RowProbes => {
  const { itemId, listingId, threadId } = ids;
  return {
    findAppliedNativeRules: async (tx) =>
      (await rules.findAppliedNativeRules(tx, listingId)) ?? 'no snapshot yet',
    findThreadSummaryById: (tx) => threads.findThreadSummaryById(tx, threadId),
    findThreadSummaryByExternal: (tx) => threads.findThreadSummaryByExternal(tx, 'ebay', 'th-1'),
    upsertOpenThreadRow: (tx) =>
      threads.upsertOpenThreadRow(tx, {
        itemId,
        channelListingId: listingId,
        channel: 'ebay',
        externalThreadId: 'th-2',
        buyerHandle: 'b',
        bindingMode: 'non_binding',
        buyerOfferCents: 1,
      }),
    listOpenItemThreads: (tx) => threads.listOpenItemThreads(tx, itemId),
    lockThreadForSaga: (tx) => threads.lockThreadForSaga(tx, threadId),
    lockCompetingOpenThreads: (tx) => threads.lockCompetingOpenThreads(tx, itemId, randomUUID()),
    findLocalChatItemRow: (tx) => localChat.findLocalChatItemRow(tx, itemId),
  };
};

const probesFor = (ids: Awaited<ReturnType<typeof seed>>): RowProbes => ({
  ...offerProbes(ids),
  ...threadProbes(ids),
});

describe('every negotiation query reads real rows through its schema', () => {
  let ctx: TestDbContext;
  beforeAll(async () => {
    ctx = await createTestDb();
  });
  afterAll(async () => {
    await ctx.pool.close();
  });

  it.each(['sparse', 'full'] as const)('parses %s rows', async (kind) => {
    const tenant = kind === 'sparse' ? ctx.tenantA : ctx.tenantB;
    const ids = await ctx.asTenant(tenant, (tx) => seed(tx, tenant, kind === 'full'));
    const probes = probesFor(ids);
    expect(Object.keys(probes).sort((a, b) => a.localeCompare(b))).toStrictEqual(
      rowQueryNames(REPO_DIR),
    );
    await expect(probesWithoutRows(ctx.pool, tenant, probes)).resolves.toStrictEqual([]);
  });
});
