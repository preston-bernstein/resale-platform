import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withTenantTx } from '#generic/db.js';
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

describe('Domain 3: Negotiation — Policy Bands, Level 0 Pushdown, Saga/OCC/Reservations & OTL', () => {
  let ctx: TestDbContext;

  beforeEach(async () => {
    ctx = await createTestDb();
  });

  afterEach(async () => {
    await ctx?.pool.close();
  });

  it('evaluates 4 deterministic bands, escalates buyer messages, respects Discogs no-counter, and guards net floor', () => {
    const reverbBounds = resolveChannelBounds({
      channel: 'reverb',
      channelAskCents: 100000,
      canonicalFloorCents: 80000,
      canonicalAutoAcceptCents: 92000,
      targetNetFloorCents: 75000, // 750 net on Reverb ~8.19%+$0.49 => ~81800 gross floor
    });
    expect(reverbBounds.floorCents).toBeGreaterThan(80000);

    // Band 1: Auto-accept
    const d1 = evaluateOffer({
      channel: 'reverb',
      buyerOfferCents: 93000,
      roundCount: 1,
      bounds: reverbBounds,
      policy: AUTO_POLICY,
    });
    expect(d1.action).toBe('accept');

    // Buyer message safety escalation EVEN WHEN offer >= auto-accept!
    const dMsg = evaluateOffer({
      channel: 'reverb',
      buyerOfferCents: 95000,
      buyerMessage: 'Can you throw in a free flight case?',
      roundCount: 1,
      bounds: reverbBounds,
      policy: AUTO_POLICY,
    });
    expect(dMsg.action).toBe('manual_review');

    // Band 2: Counter on Reverb
    const d2 = evaluateOffer({
      channel: 'reverb',
      buyerOfferCents: 84000,
      roundCount: 1,
      bounds: reverbBounds,
      policy: AUTO_POLICY,
    });
    expect(d2.action).toBe('counter');
    if (d2.action === 'counter') {
      expect(d2.counterCents).toBeGreaterThanOrEqual(reverbBounds.floorCents);
      expect(d2.counterCents).toBeGreaterThan(84000);
    }

    // Band 3: Auto-decline below floor
    const d3 = evaluateOffer({
      channel: 'reverb',
      buyerOfferCents: 70000,
      roundCount: 1,
      bounds: reverbBounds,
      policy: AUTO_POLICY,
    });
    expect(d3.action).toBe('decline');

    // Discogs does NOT support counter-offers -> Band 2 maps to manual_review
    const discogsDecision = evaluateOffer({
      channel: 'discogs',
      buyerOfferCents: 4500,
      roundCount: 1,
      bounds: { askCents: 5000, floorCents: 4000, autoAcceptCents: 4800 },
      policy: AUTO_POLICY,
    });
    expect(discogsDecision.action).toBe('manual_review');
  });

  it('syncs Level 0 native rules idempotently across eBay, Discogs, Mercari, and Etsy', async () => {
    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        const item = await tx.query<{ id: string }>(
          `INSERT INTO inventory.items (category, title, status, listing_price_cents, floor_price_cents, auto_accept_price_cents)
           VALUES ('music_media', 'Blue Train LP', 'Listed', 10000, 8000, 9500) RETURNING id`,
        );
        const ebayListing = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
             VALUES ($1, 'ebay', 'api', 'active') RETURNING id`,
            [item.rows[0]!.id],
          )
        ).rows[0]!.id;
        const discogsListing = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
             VALUES ($1, 'discogs', 'api', 'active') RETURNING id`,
            [item.rows[0]!.id],
          )
        ).rows[0]!.id;
        const etsyListing = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
             VALUES ($1, 'etsy', 'api', 'active') RETURNING id`,
            [item.rows[0]!.id],
          )
        ).rows[0]!.id;

        const bounds = { askCents: 10000, floorCents: 8000, autoAcceptCents: 9500 };

        // eBay: needs push -> applied -> subsequent sync is a zero-API no-op!
        const ebayDesired = computeDesiredNativeRules('ebay', true, bounds);
        expect(ebayDesired.autoAcceptCents).toBe(9500);
        expect(ebayDesired.autoDeclineCents).toBe(8000);
        const s1 = await syncDesiredNativeRules(tx, ebayListing, ebayDesired);
        expect(s1).toEqual({ needsPush: true, syncStatus: 'pending_push' });

        await markNativeRulesApplied(tx, ebayListing, ebayDesired);
        const s2 = await syncDesiredNativeRules(tx, ebayListing, ebayDesired);
        expect(s2).toEqual({ needsPush: false, syncStatus: 'in_sync' });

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
        const etsyDesired = computeDesiredNativeRules('etsy', true, bounds);
        expect(etsyDesired.maxDiscountPct).toBe(20);
        const se = await syncDesiredNativeRules(tx, etsyListing, etsyDesired);
        expect(se).toEqual({ needsPush: false, syncStatus: 'awaiting_manual' });
      },
      { role: 'resale_app' },
    );
  });

  it('enforces 1-of-1 concurrent Saga Reservation mutex, compensation on API failure, OCC, and offer_events immutability', async () => {
    const alerts = new InMemoryAlertSink();
    let itemId = '';
    let reverbListingId = '';
    let ebayListingId = '';
    let reverbThreadId = '';
    let ebayThreadId = '';

    await withTenantTx(
      ctx.pool,
      ctx.tenantA,
      async (tx) => {
        itemId = (
          await tx.query<{ id: string }>(
            `INSERT INTO inventory.items (category, title, status, listing_price_cents, floor_price_cents, auto_accept_price_cents)
             VALUES ('music_gear', 'Prophet-6 Synth', 'Listed', 220000, 190000, 205000) RETURNING id`,
          )
        ).rows[0]!.id;

        reverbListingId = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
             VALUES ($1, 'reverb', 'api', 'active') RETURNING id`,
            [itemId],
          )
        ).rows[0]!.id;
        ebayListingId = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
             VALUES ($1, 'ebay', 'api', 'active') RETURNING id`,
            [itemId],
          )
        ).rows[0]!.id;

        const r1 = await ingestInboundOffer(
          tx,
          {
            itemId,
            channelListingId: reverbListingId,
            channel: 'reverb',
            externalThreadId: 'REV-OFFER-1',
            buyerHandle: 'synth_fan',
            bindingMode: 'binding_payment_pending',
            buyerOfferCents: 206000,
            estimatedNetCents: 189000,
            idempotencyKey: 'rev-1',
          },
          alerts,
        );
        reverbThreadId = r1.threadId;

        // Second competing offer on eBay fires competing-offers comparison alert!
        const r2 = await ingestInboundOffer(
          tx,
          {
            itemId,
            channelListingId: ebayListingId,
            channel: 'ebay',
            externalThreadId: 'EBAY-OFFER-1',
            buyerHandle: 'ebay_buyer',
            bindingMode: 'binding_payment_pending',
            buyerOfferCents: 208000,
            estimatedNetCents: 180400,
            idempotencyKey: 'ebay-1',
          },
          alerts,
        );
        ebayThreadId = r2.threadId;
        expect(r2.competingOpenChannels).toBe(2);
        expect(alerts.messages).toHaveLength(1);

        // Offer events ledger is strictly immutable
        await expectSqlReject(
          tx,
          () =>
            tx.query(`DELETE FROM negotiation.offer_events WHERE thread_id = $1`, [reverbThreadId]),
          /permission denied|immutable/,
        );

        // OCC conflict check: stale expectedVersion returns false without overwriting
        const staleOk = await updateThreadWithOcc(tx, {
          threadId: reverbThreadId,
          expectedVersion: 999,
          newStatus: 'declined',
          newTurn: 'terminal',
          eventType: 'declined',
          actor: 'seller_auto',
          rationale: 'stale write',
          idempotencyKey: 'stale-1',
        });
        expect(staleOk).toBe(false);
      },
      { role: 'resale_app' },
    );

    // 1. Test Saga COMPENSATION when external Reverb API fails during Pivot Step
    const failedSaga = await executeSagaAcceptOffer({
      pool: ctx.pool,
      tenantId: ctx.tenantA,
      itemId,
      threadId: reverbThreadId,
      expectedVersion: 1,
      channel: 'reverb',
      agreedPriceCents: 206000,
      bindingMode: 'binding_payment_pending',
      idempotencyKey: 'accept-fail-1',
      externalAcceptFn: async () => {
        throw new Error('Buyer retracted offer 1 second ago');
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
          [itemId],
        );
        expect(st.rows[0]!.status).toBe('Listed');
      },
      { role: 'resale_app' },
    );

    // 2. Test CONCURRENT Saga Accept across Reverb & eBay -> AT MOST ONE WINS!
    let externalAcceptCalls = 0;
    const [resReverb, resEbay] = await Promise.all([
      executeSagaAcceptOffer({
        pool: ctx.pool,
        tenantId: ctx.tenantA,
        itemId,
        threadId: reverbThreadId,
        expectedVersion: 1,
        channel: 'reverb',
        agreedPriceCents: 206000,
        bindingMode: 'binding_payment_pending',
        idempotencyKey: 'accept-rev-win',
        externalAcceptFn: async () => {
          externalAcceptCalls++;
        },
      }),
      executeSagaAcceptOffer({
        pool: ctx.pool,
        tenantId: ctx.tenantA,
        itemId,
        threadId: ebayThreadId,
        expectedVersion: 1,
        channel: 'ebay',
        agreedPriceCents: 208000,
        bindingMode: 'binding_payment_pending',
        idempotencyKey: 'accept-ebay-lose',
        externalAcceptFn: async () => {
          externalAcceptCalls++;
        },
      }),
    ]);

    const outcomes = [resReverb.outcome, resEbay.outcome].sort();
    expect(outcomes).toEqual(['accepted', 'blocked_already_reserved']);
    expect(externalAcceptCalls).toBe(1);
  });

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

        const poshListing = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
             VALUES ($1, 'poshmark', 'assisted', 'active') RETURNING id`,
            [itemId],
          )
        ).rows[0]!.id;

        const ebayListing = (
          await tx.query<{ id: string }>(
            `INSERT INTO listings.channel_listings (item_id, channel, execution_mode, status)
             VALUES ($1, 'ebay', 'api', 'active') RETURNING id`,
            [itemId],
          )
        ).rows[0]!.id;

        // First Poshmark OTL: 10% off $150 = $135 (minus $2.12 shipping = $132.88 >= $110 floor)
        const otl1 = await computePoshmarkNextOtl(tx, {
          channelListingId: poshListing,
          currentAskCents: 15000,
          channelFloorCents: 11000,
        });
        expect(otl1.eligible).toBe(true);
        expect(otl1.offeredPriceCents).toBe(13500);

        await recordOutboundOffer(tx, {
          channelListingId: poshListing,
          channel: 'poshmark',
          offeredPriceCents: 13500,
          shippingDiscountCents: 212,
          currentAskCents: 15000,
          status: 'sent',
          ttlHours: 24,
        });

        // Second Poshmark OTL within 90 days: 10% below $135 = $121 (minus $2.12 = $118.88 >= $110 -> eligible)
        const otl2 = await computePoshmarkNextOtl(tx, {
          channelListingId: poshListing,
          currentAskCents: 15000,
          channelFloorCents: 11000,
        });
        expect(otl2.eligible).toBe(true);
        expect(otl2.offeredPriceCents).toBe(12100);

        await recordOutboundOffer(tx, {
          channelListingId: poshListing,
          channel: 'poshmark',
          offeredPriceCents: 12100,
          shippingDiscountCents: 212,
          currentAskCents: 15000,
          status: 'sent',
          ttlHours: 24,
        });

        // Third OTL: 10% below $121 = $108 -> breaches $110 floor -> blocked!
        const otl3 = await computePoshmarkNextOtl(tx, {
          channelListingId: poshListing,
          currentAskCents: 15000,
          channelFloorCents: 11000,
        });
        expect(otl3.eligible).toBe(false);

        // eBay watcher offer: eligible first time, blocked while active 4-day offer is live
        const eb1 = await computeEbayWatcherOffer(tx, {
          channelListingId: ebayListing,
          currentAskCents: 15000,
          channelFloorCents: 11000,
        });
        expect(eb1.eligible).toBe(true);
        expect(eb1.offeredPriceCents).toBe(13500);
        await recordOutboundOffer(tx, {
          channelListingId: ebayListing,
          channel: 'ebay',
          offeredPriceCents: 13500,
          currentAskCents: 15000,
          status: 'sent',
          externalOfferId: 'EBAY-WO-1',
          ttlHours: 96,
        });
        const eb2 = await computeEbayWatcherOffer(tx, {
          channelListingId: ebayListing,
          currentAskCents: 15000,
          channelFloorCents: 11000,
        });
        expect(eb2.eligible).toBe(false);

        // Depop Decision Card explicitly flags nonBindingWarning = true
        const depopCard = buildAssistedDecisionCard({
          channel: 'depop',
          offerGrossCents: 12000,
          acquisitionCostCents: 4000,
          bounds: { askCents: 15000, floorCents: 11000, autoAcceptCents: 13500 },
          policy: AUTO_POLICY,
        });
        expect(depopCard.nonBindingWarning).toBe(true);
        expect(depopCard.bindingMode).toBe('non_binding');

        // Local cash FB Marketplace card shows $0 fee + polite reply
        const fbCard = buildAssistedDecisionCard({
          channel: 'fb_marketplace',
          offerGrossCents: 12000,
          acquisitionCostCents: 4000,
          bounds: { askCents: 14000, floorCents: 11000, autoAcceptCents: 12000 },
          policy: AUTO_POLICY,
        });
        expect(fbCard.channelFeeCents).toBe(0);
        expect(fbCard.estimatedProfitCents).toBe(8000);
        expect(fbCard.recommendedAction).toBe('ACCEPT');
        expect(fbCard.cannedLocalReply).toContain('$120.00');

        // Atomic local pickup reservation locks item to Sale Pending & blocks second reservation
        const hold = await startLocalPickupReservation(tx, {
          itemId,
          channel: 'fb_marketplace',
          agreedPriceCents: 12000,
          buyerLabel: 'Alex M.',
          holdMinutes: 120,
        });
        const st1 = await tx.query<{ status: string }>(
          `SELECT status FROM inventory.items WHERE id = $1`,
          [itemId],
        );
        expect(st1.rows[0]!.status).toBe('Sale Pending');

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
        const st2 = await tx.query<{ status: string }>(
          `SELECT status FROM inventory.items WHERE id = $1`,
          [itemId],
        );
        expect(st2.rows[0]!.status).toBe('Listed');
      },
      { role: 'resale_app' },
    );
  });
});
