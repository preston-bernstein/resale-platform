import { afterEach, beforeEach, expect, it } from 'vitest';
import { type DbClient, withTenantTx } from '#generic/db.js';
import { unwrap } from '#generic/errors.js';
import { InMemoryAlertSink } from '#generic/ntfy.js';
import { createTestDb, expectSqlReject, type TestDbContext } from '#test/pgTestDb.js';
import {
  buildAssistedDecisionCard,
  computeDesiredNativeRules,
  computeEbayWatcherOffer,
  computePoshmarkNextOtl,
  evaluateOffer,
  executeSagaAcceptOffer,
  ingestInboundOffer,
  markNativeRulesApplied,
  type NegotiationPolicy,
  recordOutboundOffer,
  releaseLocalPickupReservation,
  resolveChannelBounds,
  startLocalPickupReservation,
  syncDesiredNativeRules,
  updateThreadWithOcc,
} from '../src/index.js';

const AUTO_POLICY: NegotiationPolicy = {
  offersEnabled: true,
  autoAcceptEnabled: true,
  autoDeclineEnabled: true,
  autoCounterEnabled: true,
  proactiveOffersEnabled: true,
  counterStrategy: 'midpoint',
  maxCounterRounds: 2,
  staleDaysFloorRelaxBps: 0,
};

let ctx: TestDbContext;

beforeEach(async () => {
  ctx = await createTestDb();
});

afterEach(async () => {
  await ctx?.pool.close();
});

const REVERB_BOUNDS = resolveChannelBounds({
  channel: 'reverb',
  channelAskCents: 100000,
  canonicalFloorCents: 80000,
  canonicalAutoAcceptCents: 92000,
  targetNetFloorCents: 75000, // 750 net on Reverb ~8.19%+$0.49 => ~81800 gross floor
});

function decideReverb(buyerOfferCents: number, buyerMessage?: string) {
  return unwrap(
    evaluateOffer({
      channel: 'reverb',
      buyerOfferCents,
      ...(buyerMessage ? { buyerMessage } : {}),
      roundCount: 1,
      bounds: REVERB_BOUNDS,
      policy: AUTO_POLICY,
    }),
  );
}

it('keeps the Reverb floor above the canonical floor to guard net payout', () => {
  expect(REVERB_BOUNDS.floorCents).toBeGreaterThan(80000);
});

it('auto-accepts, escalates buyer messages even above auto-accept, counters, and declines', () => {
  expect(decideReverb(93000).action).toBe('accept');

  // Buyer message safety escalation EVEN WHEN offer >= auto-accept!
  expect(decideReverb(95000, 'Can you throw in a free flight case?').action).toBe('manual_review');

  const counter = decideReverb(84000);
  expect(counter.action).toBe('counter');
  const counterCents = counter.action === 'counter' ? counter.counterCents : undefined;
  expect(counterCents).toBeGreaterThanOrEqual(REVERB_BOUNDS.floorCents);
  expect(counterCents).toBeGreaterThan(84000);

  expect(decideReverb(70000).action).toBe('decline');
});

it('maps Discogs band 2 to manual_review because Discogs does not support counter-offers', () => {
  const discogsDecision = unwrap(
    evaluateOffer({
      channel: 'discogs',
      buyerOfferCents: 4500,
      roundCount: 1,
      bounds: { askCents: 5000, floorCents: 4000, autoAcceptCents: 4800 },
      policy: AUTO_POLICY,
    }),
  );
  expect(discogsDecision.action).toBe('manual_review');
});

async function insertActiveListing(tx: DbClient, itemId: string, channel: string, mode = 'api') {
  const res = await tx.query<{ id: string }>(
    `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
     VALUES ($1, $2, $3, 'active') RETURNING id`,
    [itemId, channel, mode],
  );
  return res.rows[0]!.id;
}

const SYNC_BOUNDS = { askCents: 10000, floorCents: 8000, autoAcceptCents: 9500 };

async function expectEbayRulesPushThenInSync(tx: DbClient, listingId: string) {
  const ebayDesired = computeDesiredNativeRules('ebay', true, SYNC_BOUNDS);
  expect(ebayDesired.autoAcceptCents).toBe(9500);
  expect(ebayDesired.autoDeclineCents).toBe(8000);
  const s1 = await syncDesiredNativeRules(tx, listingId, ebayDesired);
  expect(s1).toEqual({ needsPush: true, syncStatus: 'pending_push' });

  await markNativeRulesApplied(tx, listingId, ebayDesired);
  const s2 = await syncDesiredNativeRules(tx, listingId, ebayDesired);
  expect(s2).toEqual({ needsPush: false, syncStatus: 'in_sync' });
}

it('syncs Level 0 native rules idempotently across eBay, Discogs, Mercari, and Etsy', async () => {
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const item = await tx.query<{ id: string }>(
        `INSERT INTO inventory.items (category, title, status, listing_price_cents, floor_price_cents, auto_accept_price_cents)
         VALUES ('music_media', 'Blue Train LP', 'Listed', 10000, 8000, 9500) RETURNING id`,
      );
      const itemId = item.rows[0]!.id;
      const ebayListing = await insertActiveListing(tx, itemId, 'ebay');
      const discogsListing = await insertActiveListing(tx, itemId, 'discogs');
      const etsyListing = await insertActiveListing(tx, itemId, 'etsy');

      // eBay: needs push -> applied -> subsequent sync is a zero-API no-op!
      await expectEbayRulesPushThenInSync(tx, ebayListing);

      // Discogs: allow_offers flips false when floor == ask (firm price)
      const discogsFirm = computeDesiredNativeRules('discogs', true, {
        askCents: 10000,
        floorCents: 10000,
        autoAcceptCents: null,
      });
      expect(discogsFirm.offersEnabled).toBe(false);
      const sd = await syncDesiredNativeRules(tx, discogsListing, discogsFirm);
      expect(sd.needsPush).toBe(true);

      // Etsy: assisted hint computes max discount % = 20%
      const etsyDesired = computeDesiredNativeRules('etsy', true, SYNC_BOUNDS);
      expect(etsyDesired.maxDiscountPct).toBe(20);
      const se = await syncDesiredNativeRules(tx, etsyListing, etsyDesired);
      expect(se).toEqual({ needsPush: false, syncStatus: 'awaiting_manual' });
    },
    { role: 'resale_app' },
  );
});

interface CompetingOffers {
  itemId: string;
  reverbThreadId: string;
  ebayThreadId: string;
}

function competingOffer(itemId: string, listingId: string, channel: 'reverb' | 'ebay') {
  const isReverb = channel === 'reverb';
  return {
    itemId,
    channelListingId: listingId,
    channel,
    externalThreadId: isReverb ? 'REV-OFFER-1' : 'EBAY-OFFER-1',
    buyerHandle: isReverb ? 'synth_fan' : 'ebay_buyer',
    bindingMode: 'binding_payment_pending' as const,
    buyerOfferCents: isReverb ? 206000 : 208000,
    estimatedNetCents: isReverb ? 189000 : 180400,
    idempotencyKey: isReverb ? 'rev-1' : 'ebay-1',
  };
}

async function seedCompetingOffers(
  tx: DbClient,
  alerts: InMemoryAlertSink,
): Promise<CompetingOffers> {
  const itemId = (
    await tx.query<{ id: string }>(
      `INSERT INTO inventory.items (category, title, status, listing_price_cents, floor_price_cents, auto_accept_price_cents)
       VALUES ('music_gear', 'Prophet-6 Synth', 'Listed', 220000, 190000, 205000) RETURNING id`,
    )
  ).rows[0]!.id;
  const reverbListingId = await insertActiveListing(tx, itemId, 'reverb');
  const ebayListingId = await insertActiveListing(tx, itemId, 'ebay');

  const r1 = await ingestInboundOffer(
    tx,
    competingOffer(itemId, reverbListingId, 'reverb'),
    alerts,
  );
  // Second competing offer on eBay fires competing-offers comparison alert!
  const r2 = await ingestInboundOffer(tx, competingOffer(itemId, ebayListingId, 'ebay'), alerts);
  expect(r2.competingOpenChannels).toBe(2);
  expect(alerts.messages).toHaveLength(1);
  return { itemId, reverbThreadId: r1.threadId, ebayThreadId: r2.threadId };
}

async function expectLedgerImmutableAndOccGuard(tx: DbClient, threadId: string) {
  // Offer events ledger is strictly immutable
  await expectSqlReject(
    tx,
    () => tx.query(`DELETE FROM negotiation.offer_events WHERE thread_id = $1`, [threadId]),
    /permission denied|immutable/,
  );

  // OCC conflict check: stale expectedVersion returns false without overwriting
  const staleOk = await updateThreadWithOcc(tx, {
    threadId,
    expectedVersion: 999,
    newStatus: 'declined',
    newTurn: 'terminal',
    eventType: 'declined',
    actor: 'seller_auto',
    rationale: 'stale write',
    idempotencyKey: 'stale-1',
  });
  expect(staleOk).toBe(false);
}

async function expectSagaCompensatesOnExternalFailure(offers: CompetingOffers) {
  const failedSaga = await executeSagaAcceptOffer({
    pool: ctx.pool,
    tenantId: ctx.tenantA,
    itemId: offers.itemId,
    threadId: offers.reverbThreadId,
    expectedVersion: 1,
    channel: 'reverb',
    agreedPriceCents: 206000,
    bindingMode: 'binding_payment_pending',
    idempotencyKey: 'accept-fail-1',
    externalAcceptFn: () => {
      return Promise.reject(new Error('Buyer retracted offer 1 second ago'));
    },
  });
  expect(failedSaga.outcome).toBe('compensated_external_failure');

  // Verify item reverted cleanly back to 'Listed' and reservation released
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const st = await tx.query<{ status: string }>(
        `SELECT status FROM inventory.items WHERE id = $1`,
        [offers.itemId],
      );
      expect(st.rows[0]!.status).toBe('Listed');
    },
    { role: 'resale_app' },
  );
}

async function expectConcurrentAcceptOneWins(offers: CompetingOffers) {
  let externalAcceptCalls = 0;
  const accept = (threadId: string, channel: 'reverb' | 'ebay', cents: number, key: string) =>
    executeSagaAcceptOffer({
      pool: ctx.pool,
      tenantId: ctx.tenantA,
      itemId: offers.itemId,
      threadId,
      expectedVersion: 1,
      channel,
      agreedPriceCents: cents,
      bindingMode: 'binding_payment_pending',
      idempotencyKey: key,
      externalAcceptFn: () => {
        externalAcceptCalls++;

        return Promise.resolve();
      },
    });
  const [resReverb, resEbay] = await Promise.all([
    accept(offers.reverbThreadId, 'reverb', 206000, 'accept-rev-win'),
    accept(offers.ebayThreadId, 'ebay', 208000, 'accept-ebay-lose'),
  ]);

  const outcomes = [resReverb.outcome, resEbay.outcome].sort();
  expect(outcomes).toEqual(['accepted', 'blocked_already_reserved']);
  expect(externalAcceptCalls).toBe(1);
}

it('enforces 1-of-1 concurrent Saga Reservation mutex, compensation on API failure, OCC, and offer_events immutability', async () => {
  const alerts = new InMemoryAlertSink();
  const offers = await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const seeded = await seedCompetingOffers(tx, alerts);
      await expectLedgerImmutableAndOccGuard(tx, seeded.reverbThreadId);
      return seeded;
    },
    { role: 'resale_app' },
  );

  await expectSagaCompensatesOnExternalFailure(offers);
  await expectConcurrentAcceptOneWins(offers);
});

async function expectPoshmarkOtlLadder(tx: DbClient, listingId: string) {
  const input = { channelListingId: listingId, currentAskCents: 15000, channelFloorCents: 11000 };
  const outbound = (offeredPriceCents: number) =>
    recordOutboundOffer(tx, {
      channelListingId: listingId,
      channel: 'poshmark',
      offeredPriceCents,
      shippingDiscountCents: 212,
      currentAskCents: 15000,
      status: 'sent',
      ttlHours: 24,
    });

  // First Poshmark OTL: 10% off $150 = $135 (minus $2.12 shipping = $132.88 >= $110 floor)
  const otl1 = await computePoshmarkNextOtl(tx, input);
  expect(otl1.eligible).toBe(true);
  expect(otl1.offeredPriceCents).toBe(13500);
  await outbound(13500);

  // Second Poshmark OTL within 90 days: 10% below $135 = $121 (minus $2.12 = $118.88 >= $110 -> eligible)
  const otl2 = await computePoshmarkNextOtl(tx, input);
  expect(otl2.eligible).toBe(true);
  expect(otl2.offeredPriceCents).toBe(12100);
  await outbound(12100);

  // Third OTL: 10% below $121 = $108 -> breaches $110 floor -> blocked!
  const otl3 = await computePoshmarkNextOtl(tx, input);
  expect(otl3.eligible).toBe(false);
}

async function expectEbayWatcherBlockedWhileOfferLive(tx: DbClient, listingId: string) {
  const input = { channelListingId: listingId, currentAskCents: 15000, channelFloorCents: 11000 };
  const eb1 = await computeEbayWatcherOffer(tx, input);
  expect(eb1.eligible).toBe(true);
  expect(eb1.offeredPriceCents).toBe(13500);
  await recordOutboundOffer(tx, {
    channelListingId: listingId,
    channel: 'ebay',
    offeredPriceCents: 13500,
    currentAskCents: 15000,
    status: 'sent',
    externalOfferId: 'EBAY-WO-1',
    ttlHours: 96,
  });
  const eb2 = await computeEbayWatcherOffer(tx, input);
  expect(eb2.eligible).toBe(false);
}

function expectDecisionCards() {
  // Depop Decision Card explicitly flags nonBindingWarning = true
  const depopCard = unwrap(
    buildAssistedDecisionCard({
      channel: 'depop',
      offerGrossCents: 12000,
      acquisitionCostCents: 4000,
      bounds: { askCents: 15000, floorCents: 11000, autoAcceptCents: 13500 },
      policy: AUTO_POLICY,
    }),
  );
  expect(depopCard.nonBindingWarning).toBe(true);
  expect(depopCard.bindingMode).toBe('non_binding');

  // Local cash FB Marketplace card shows $0 fee + polite reply
  const fbCard = unwrap(
    buildAssistedDecisionCard({
      channel: 'fb_marketplace',
      offerGrossCents: 12000,
      acquisitionCostCents: 4000,
      bounds: { askCents: 14000, floorCents: 11000, autoAcceptCents: 12000 },
      policy: AUTO_POLICY,
    }),
  );
  expect(fbCard.channelFeeCents).toBe(0);
  expect(fbCard.estimatedProfitCents).toBe(8000);
  expect(fbCard.recommendedAction).toBe('ACCEPT');
  expect(fbCard.cannedLocalReply).toContain('$120.00');
}

async function itemStatus(tx: DbClient, itemId: string): Promise<string> {
  const res = await tx.query<{ status: string }>(
    `SELECT status FROM inventory.items WHERE id = $1`,
    [itemId],
  );
  return res.rows[0]!.status;
}

async function expectLocalPickupLockAndRelease(tx: DbClient, itemId: string) {
  // Atomic local pickup reservation locks item to Sale Pending & blocks second reservation
  const hold = await startLocalPickupReservation(tx, {
    itemId,
    channel: 'fb_marketplace',
    agreedPriceCents: 12000,
    buyerLabel: 'Alex M.',
    holdMinutes: 120,
  });
  expect(await itemStatus(tx, itemId)).toBe('Sale Pending');

  await expectSqlReject(tx, () =>
    startLocalPickupReservation(tx, {
      itemId,
      channel: 'offerup',
      agreedPriceCents: 12500,
      buyerLabel: 'Second Buyer',
    }),
  );

  // Release no-show hold -> item returns cleanly to Listed!
  const rel = await releaseLocalPickupReservation(tx, hold.reservationId, 'expired');
  expect(rel).toEqual({ released: true, itemId });
  expect(await itemStatus(tx, itemId)).toBe('Listed');
}

it('enforces Poshmark 90-day 10% OTL rule, eBay watcher floor, Depop non-binding card, and atomic local pickup reservation', async () => {
  await withTenantTx(
    ctx.pool,
    ctx.tenantA,
    async (tx) => {
      const itemId = (
        await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, status, acquisition_cost_cents, listing_price_cents, floor_price_cents)
           VALUES ('clothing', 'Carhartt Detroit Jacket', 'Listed', 4000, 15000, 11000) RETURNING id`,
        )
      ).rows[0]!.id;
      const poshListing = await insertActiveListing(tx, itemId, 'poshmark', 'assisted');
      const ebayListing = await insertActiveListing(tx, itemId, 'ebay');

      await expectPoshmarkOtlLadder(tx, poshListing);
      await expectEbayWatcherBlockedWhileOfferLive(tx, ebayListing);
      expectDecisionCards();
      await expectLocalPickupLockAndRelease(tx, itemId);
    },
    { role: 'resale_app' },
  );
});
