import { describe, expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { buildAadScope } from '../core/rateLimits.js';
import {
  validateWebhookRequestEnvelope,
  verifyEbayEcdsaSignature,
  verifyHmacSha256Signature,
} from '../core/webhookVerify.js';
import { assertActionCooldown, assertSlidingWindowCap } from '../services/pacing.js';
import { type AdapterListingPayload, ConnectorPlatformError } from '../types.js';
import { createDiscogsAdapter } from './discogs.js';
import { createEbayAdapter } from './ebay.js';
import { createEtsyAdapter } from './etsy.js';
import { createReverbAdapter } from './reverb.js';

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeStubFetch(
  handler: (method: string, url: string, body: string) => Response,
): typeof fetch {
  return async (input) => {
    const req = input as Request;
    const body = req.method === 'GET' || req.method === 'HEAD' ? '' : await req.text();
    return handler(req.method, req.url, body);
  };
}

const SAMPLE_PAYLOAD: AdapterListingPayload = {
  itemId: '11111111-1111-4111-8111-111111111111',
  title: 'Vintage Fender Stratocaster',
  description: 'Clean player grade',
  conditionLabel: 'Excellent',
  priceCents: 125000,
  photoKeys: [],
  categorySpecific: {
    make: 'Fender',
    model: 'Stratocaster',
    discogs_release_id: 98765,
    sleeve_condition: 'VG+',
    taxonomy_id: 42,
  },
  locationCode: 'BIN-A1',
};

describe('domains/channels Tier 1 adapters unit coverage', () => {
  it('exercises all eBay adapter ports (listing CRUD, pause/resume/delist, remote state, rules, offers, orders)', async () => {
    const ebayRoutes: ReadonlyArray<[string, () => Response]> = [
      ['/inventory_item/', () => new Response(null, { status: 204 })],
      ['/publish', () => jsonRes({ listingId: 'itm-99' })],
      ['/offer/missing', () => jsonRes({}, 404)],
      [
        '/offer/paused',
        () =>
          jsonRes({
            status: 'PUBLISHED',
            availableQuantity: 0,
            pricingSummary: { price: { value: '1250.00' } },
          }),
      ],
      [
        '/offer/active',
        () =>
          jsonRes({
            status: 'PUBLISHED',
            availableQuantity: 1,
            pricingSummary: { price: { value: '1250.00' } },
          }),
      ],
      ['/offer/ended', () => jsonRes({ status: 'ENDED' })],
      [
        '/offers?status=PENDING',
        () =>
          jsonRes({
            offers: [
              {
                offerId: 'bo-1',
                listingId: 'itm-99',
                buyerUsername: 'alice',
                priceCents: 110000,
                buyerMessage: 'Ships fast?',
                expiresAt: '2026-12-01T00:00:00Z',
              },
            ],
          }),
      ],
      ['/send_offer_to_interested_buyers', () => jsonRes({ offers: [{ offerId: 'pro-1' }] })],
      [
        '/sell/fulfillment/v1/order',
        () =>
          jsonRes({
            orders: [
              {
                orderId: 'ord-1',
                creationDate: '2026-11-30T10:00:00Z',
                orderPaymentStatus: 'PAID',
                lineItems: [{ legacyItemId: 'itm-99', total: { value: '1250.00' } }, {}],
              },
            ],
          }),
      ],
    ];
    const fetchImpl = makeStubFetch((method, url) => {
      if (url.endsWith('/offer') && method === 'POST') return jsonRes({ offerId: 'off-1' });
      const matched = ebayRoutes.find(([frag]) => url.includes(frag));
      return matched ? matched[1]() : jsonRes({ ok: true });
    });

    const ebay = createEbayAdapter({ sandbox: false, fetchImpl });
    const created = await ebay.listingPort!.createListing('tok', SAMPLE_PAYLOAD);
    expect(created).toEqual({
      externalListingId: 'off-1',
      externalUrl: 'https://www.ebay.com/itm/itm-99',
    });
    const draft = await ebay.listingPort!.createListing('tok', SAMPLE_PAYLOAD, { draftOnly: true });
    expect(draft).toEqual({ externalListingId: 'off-1' });

    expect(
      await ebay.listingPort!.updateListing('tok', 'off-1', {
        priceCents: 120000,
        description: 'd',
      }),
    ).toEqual({ ok: true });
    expect(await ebay.listingPort!.pauseListing('tok', 'off-1')).toEqual({ ok: true });
    expect(await ebay.listingPort!.resumeListing('tok', 'off-1')).toEqual({ ok: true });
    expect(await ebay.listingPort!.delist('tok', 'off-1')).toEqual({ ok: true });
    expect(await ebay.listingPort!.delist('tok', 'missing')).toEqual({
      ok: false,
      reason: 'not_found',
    });

    expect(await ebay.listingPort!.getRemoteState('tok', 'active')).toEqual({
      exists: true,
      status: 'active',
      priceCents: 125000,
    });
    expect(await ebay.listingPort!.getRemoteState('tok', 'paused')).toEqual({
      exists: true,
      status: 'paused',
      priceCents: 125000,
    });
    expect(await ebay.listingPort!.getRemoteState('tok', 'ended')).toEqual({
      exists: true,
      status: 'ended',
      priceCents: null,
    });
    expect(await ebay.listingPort!.getRemoteState('tok', 'missing')).toEqual({
      exists: false,
      status: 'ended',
      priceCents: null,
    });

    expect(
      await ebay.negotiationRulesPort!.pushNativeRules('tok', 'off-1', {
        offersEnabled: true,
        autoAcceptCents: 120000,
        autoDeclineCents: 100000,
      }),
    ).toEqual({ applied: true });

    const offers = await ebay.offerApiPort!.listOpenOffers('tok');
    expect(offers).toHaveLength(1);
    expect(offers[0]!.buyerHandle).toBe('alice');
    await ebay.offerApiPort!.acceptOffer('tok', 'bo-1');
    await ebay.offerApiPort!.declineOffer('tok', 'bo-1');
    await ebay.offerApiPort!.counterOffer!('tok', 'bo-1', 115000);
    expect(await ebay.offerApiPort!.sendProactiveOffer!('tok', 'itm-99', 112000)).toEqual({
      externalOfferId: 'pro-1',
    });

    const orders = await ebay.orderSyncPort!.fetchRecentOrders(
      'tok',
      new Date('2026-11-01T00:00:00Z'),
    );
    expect(orders).toEqual([
      {
        externalOrderId: 'ord-1:itm-99',
        externalListingId: 'itm-99',
        salePriceCents: 125000,
        saleDate: '2026-11-30',
        paid: true,
      },
    ]);
  });

  it('exercises all Reverb adapter ports (listing CRUD, remote state, rules, offers, orders)', async () => {
    const fetchImpl = makeStubFetch((method, url) => {
      if (url.endsWith('/listings') && method === 'POST') {
        return jsonRes({
          listing: { id: 555, _links: { web: { href: 'https://reverb.com/item/555' } } },
        });
      }
      if (url.includes('/listings/missing')) return jsonRes({}, 404);
      if (url.includes('/listings/live') && method === 'GET') {
        return jsonRes({ state: { slug: 'live' }, price: { amount_cents: 125000 } });
      }
      if (url.includes('/my/offers')) {
        return jsonRes({
          offers: [
            {
              id: 77,
              listing_id: 555,
              buyer_name: 'bob',
              price: { amount_cents: 115000 },
              message: 'mint?',
              expires_at: '2026-12-01T00:00:00Z',
            },
          ],
        });
      }
      if (url.includes('/my/orders/selling/all')) {
        return jsonRes({
          orders: [
            {
              order_number: 'RV-1',
              product_id: 555,
              status: 'paid',
              created_at: '2026-11-30T10:00:00Z',
              amount_product: { amount_cents: 125000 },
            },
          ],
        });
      }
      return jsonRes({ ok: true });
    });

    const reverb = createReverbAdapter({ sandbox: false, fetchImpl });
    expect(await reverb.listingPort!.createListing('tok', SAMPLE_PAYLOAD)).toEqual({
      externalListingId: '555',
      externalUrl: 'https://reverb.com/item/555',
    });
    expect(
      await reverb.listingPort!.updateListing('tok', '555', {
        title: 't',
        description: 'd',
        priceCents: 120000,
      }),
    ).toEqual({ ok: true });
    expect(await reverb.listingPort!.pauseListing('tok', '555')).toEqual({ ok: true });
    expect(await reverb.listingPort!.resumeListing('tok', '555')).toEqual({ ok: true });
    expect(await reverb.listingPort!.delist('tok', '555')).toEqual({ ok: true });
    expect(await reverb.listingPort!.getRemoteState('tok', 'live')).toEqual({
      exists: true,
      status: 'active',
      priceCents: 125000,
    });
    expect(await reverb.listingPort!.getRemoteState('tok', 'missing')).toEqual({
      exists: false,
      status: 'ended',
      priceCents: null,
    });
    expect(
      await reverb.negotiationRulesPort!.pushNativeRules('tok', '555', {
        offersEnabled: true,
        autoAcceptCents: null,
        autoDeclineCents: null,
      }),
    ).toEqual({ applied: true });

    const offers = await reverb.offerApiPort!.listOpenOffers('tok');
    expect(offers[0]!.externalOfferId).toBe('77');
    await reverb.offerApiPort!.acceptOffer('tok', '77');
    await reverb.offerApiPort!.declineOffer('tok', '77');
    await reverb.offerApiPort!.counterOffer!('tok', '77', 118000);

    const orders = await reverb.orderSyncPort!.fetchRecentOrders(
      'tok',
      new Date('2026-11-01T00:00:00Z'),
    );
    expect(orders[0]!.paid).toBe(true);
  });

  it('exercises all Discogs and Etsy adapter ports + config/validation guards', async () => {
    expect(() => createDiscogsAdapter({ userAgent: 'bad' })).toThrow(/DISCOGS_USER_AGENT/);
    expect(() => createEtsyAdapter({ apiKey: '', shopId: '1' })).toThrow(/ETSY_API_KEY/);

    const discogsFetch = makeStubFetch((method, url) => {
      if (url.endsWith('/marketplace/listings') && method === 'POST') {
        return jsonRes({ listing_id: 321 });
      }
      if (url.includes('/listings/missing')) return jsonRes({}, 404);
      if (url.includes('/listings/321') && method === 'GET') {
        return jsonRes({ status: 'For Sale', price: { value: 49.95 } });
      }
      if (url.includes('/marketplace/orders')) {
        return jsonRes({
          orders: [
            {
              id: 'DG-old',
              status: 'Payment Received',
              last_activity: '2025-01-01T00:00:00Z',
              items: [{ id: 1, price: { value: 10 } }],
            },
            {
              id: 'DG-1',
              status: 'Payment Received',
              last_activity: '2026-11-30T10:00:00Z',
              items: [{ id: 321, price: { value: 49.95 } }],
            },
          ],
        });
      }
      return jsonRes({ ok: true });
    });

    const discogs = createDiscogsAdapter({
      userAgent: 'ResalePlatform/1.0',
      fetchImpl: discogsFetch,
    });
    await expect(
      discogs.listingPort!.createListing('tok', { ...SAMPLE_PAYLOAD, categorySpecific: {} }),
    ).rejects.toThrow(/MISSING_RELEASE_ID/);
    expect(
      await discogs.listingPort!.createListing('tok', { ...SAMPLE_PAYLOAD, conditionLabel: 'VG+' }),
    ).toEqual({
      externalListingId: '321',
      externalUrl: 'https://www.discogs.com/sell/item/321',
    });
    expect(
      await discogs.listingPort!.updateListing('tok', '321', {
        priceCents: 4500,
        description: 'ok',
      }),
    ).toEqual({ ok: true });
    expect(await discogs.listingPort!.pauseListing('tok', '321')).toEqual({ ok: true });
    expect(await discogs.listingPort!.resumeListing('tok', '321')).toEqual({ ok: true });
    expect(await discogs.listingPort!.delist('tok', '321')).toEqual({ ok: true });
    expect(await discogs.listingPort!.getRemoteState('tok', '321')).toEqual({
      exists: true,
      status: 'active',
      priceCents: 4995,
    });
    expect(await discogs.listingPort!.getRemoteState('tok', 'missing')).toEqual({
      exists: false,
      status: 'ended',
      priceCents: null,
    });
    expect(
      await discogs.negotiationRulesPort!.pushNativeRules('tok', '321', {
        offersEnabled: false,
        autoAcceptCents: null,
        autoDeclineCents: null,
      }),
    ).toEqual({ applied: true });
    const dgOrders = await discogs.orderSyncPort!.fetchRecentOrders(
      'tok',
      new Date('2026-11-01T00:00:00Z'),
    );
    expect(dgOrders).toHaveLength(1);
    expect(dgOrders[0]!.salePriceCents).toBe(4995);

    const etsyFetch = makeStubFetch((method, url) => {
      if (url.endsWith('/listings') && method === 'POST') return jsonRes({ listing_id: 888 });
      if (url.includes('/listings/missing')) return jsonRes({}, 404);
      if (url.includes('/listings/888') && method === 'GET') {
        return jsonRes({ state: 'active', price: { amount: 4995, divisor: 100 } });
      }
      if (url.includes('/receipts')) {
        return jsonRes({
          results: [
            {
              receipt_id: 9001,
              is_paid: true,
              create_timestamp: 1764500000,
              transactions: [{ listing_id: 888, price: { amount: 4995, divisor: 100 } }],
            },
          ],
        });
      }
      return jsonRes({ ok: true });
    });

    const etsy = createEtsyAdapter({ apiKey: 'k:s', shopId: 'shop1', fetchImpl: etsyFetch });
    expect(await etsy.listingPort!.createListing('tok', SAMPLE_PAYLOAD)).toEqual({
      externalListingId: '888',
      externalUrl: 'https://www.etsy.com/listing/888',
    });
    expect(
      await etsy.listingPort!.updateListing('tok', '888', {
        title: 't',
        description: 'd',
        priceCents: 4500,
      }),
    ).toEqual({ ok: true });
    expect(await etsy.listingPort!.pauseListing('tok', '888')).toEqual({ ok: true });
    expect(await etsy.listingPort!.resumeListing('tok', '888')).toEqual({ ok: true });
    expect(await etsy.listingPort!.delist('tok', '888')).toEqual({ ok: true });
    expect(await etsy.listingPort!.getRemoteState('tok', '888')).toEqual({
      exists: true,
      status: 'active',
      priceCents: 4995,
    });
    expect(await etsy.listingPort!.getRemoteState('tok', 'missing')).toEqual({
      exists: false,
      status: 'ended',
      priceCents: null,
    });
    const etsyOrders = await etsy.orderSyncPort!.fetchRecentOrders(
      'tok',
      new Date('2025-11-01T00:00:00Z'),
    );
    expect(etsyOrders).toHaveLength(1);
    expect(etsyOrders[0]!.salePriceCents).toBe(4995);
  });

  it('hardens malformed upstream JSON, NaN offers, invalid dates/taxonomy, webhook edges, AAD scope, and pacing guards', async () => {
    const htmlFetch: typeof fetch = async () => new Response('<html>502</html>', { status: 200 });
    const badJsonEbay = createEbayAdapter({ fetchImpl: htmlFetch });
    await expect(badJsonEbay.listingPort!.getRemoteState('tok', 'off-1')).rejects.toThrow(
      ConnectorPlatformError,
    );
    await expect(
      badJsonEbay.orderSyncPort!.fetchRecentOrders('tok', new Date('invalid')),
    ).rejects.toThrow(ValidationError);

    const nanReverb = createReverbAdapter({
      fetchImpl: makeStubFetch((_m, url) =>
        url.includes('/my/offers')
          ? jsonRes({
              offers: [
                { id: 1, listing_id: 2, price: { amount_cents: Number.NaN } },
                { id: 2, listing_id: 2, price: { amount_cents: 12.5 } },
                { id: 3, listing_id: 2, price: { amount_cents: 5000 } },
              ],
            })
          : jsonRes({
              orders: [
                {
                  order_number: 'RV-2',
                  product_id: 2,
                  status: 'paid',
                  created_at: '2026-11-30T10:00:00Z',
                  amount_product: { amount_cents: -5 },
                },
              ],
            }),
      ),
    });
    const offers = await nanReverb.offerApiPort!.listOpenOffers('tok');
    expect(offers).toHaveLength(1);
    expect(offers[0]!.externalOfferId).toBe('3');
    const revOrders = await nanReverb.orderSyncPort!.fetchRecentOrders('tok', new Date());
    expect(revOrders[0]!.salePriceCents).toBe(0);

    const etsyBadTax = createEtsyAdapter({
      apiKey: 'k:s',
      shopId: '1',
      fetchImpl: async () =>
        jsonRes({
          results: [
            {
              receipt_id: 1,
              is_paid: true,
              create_timestamp: Number.NaN,
              transactions: [{ listing_id: 9 }],
            },
          ],
        }),
    });
    await expect(
      etsyBadTax.listingPort!.createListing('tok', {
        ...SAMPLE_PAYLOAD,
        categorySpecific: { taxonomy_id: 'not-a-num' },
      }),
    ).rejects.toThrow(/INVALID_TAXONOMY_ID/);
    const etsyRes = await etsyBadTax.orderSyncPort!.fetchRecentOrders('tok', new Date());
    expect(etsyRes[0]!.saleDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    expect(
      validateWebhookRequestEnvelope({ rawBody: Buffer.from('{}'), signatureHeader: '   ' })
        ?.httpStatus,
    ).toBe(401);
    expect(
      validateWebhookRequestEnvelope({
        rawBody: Buffer.from('{}'),
        signatureHeader: 'sig',
        timestampHeader: '   ',
      })?.httpStatus,
    ).toBe(400);
    expect(verifyHmacSha256Signature(Buffer.from('{}'), 'deadbeef', '')).toBe(false);
    expect(await verifyEbayEcdsaSignature(Buffer.from('{}'), '   ', async () => '')).toBe(false);
    expect(() => buildAadScope('  ', 'conn-1')).toThrow(ValidationError);

    const noopTx: DbClient = {
      async query() {
        return { rows: [], rowCount: 0 };
      },
    };
    await expect(
      assertActionCooldown(noopTx, {
        channel: 'poshmark',
        connectionId: 'c1',
        actionKind: 'poshmark_delist',
        cooldownDays: 0,
      }),
    ).rejects.toThrow(ValidationError);
    await expect(
      assertSlidingWindowCap(noopTx, {
        channel: 'poshmark',
        connectionId: 'c1',
        actionKind: 'poshmark_share',
        windowHours: 24,
        cap: 0,
      }),
    ).rejects.toThrow(ValidationError);
  });
});
