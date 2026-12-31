import { expect, it } from 'vitest';
import { ValidationError } from '#generic/errors.js';
import { createEbayAdapter } from '../../src/adapters/ebay.js';
import { ConnectorPlatformError } from '../../src/types.js';
import { jsonRes, makeStubFetch, SAMPLE_PAYLOAD } from './adapterFixtures.js';

const EBAY_ROUTES: readonly [string, () => Response][] = [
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

const EBAY_FETCH = makeStubFetch((method, url) => {
  if (url.endsWith('/offer') && method === 'POST') return jsonRes({ offerId: 'off-1' });
  const matched = EBAY_ROUTES.find(([frag]) => url.includes(frag));
  return matched ? matched[1]() : jsonRes({ ok: true });
});

const ebay = createEbayAdapter({ sandbox: false, fetchImpl: EBAY_FETCH });

it('creates eBay listings, including draft-only', async () => {
  const created = await ebay.listingPort!.createListing('tok', SAMPLE_PAYLOAD);
  expect(created).toEqual({
    externalListingId: 'off-1',
    externalUrl: 'https://www.ebay.com/itm/itm-99',
  });
  const draft = await ebay.listingPort!.createListing('tok', SAMPLE_PAYLOAD, { draftOnly: true });
  expect(draft).toEqual({ externalListingId: 'off-1' });
});

it('updates, pauses, resumes and delists eBay listings', async () => {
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
});

it('reads eBay remote state for active, paused, ended and missing offers', async () => {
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
});

it('pushes eBay native rules and works the offer API', async () => {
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
});

it('fetches recent eBay orders, skipping line items without a legacy id', async () => {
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

it('rejects malformed upstream JSON and invalid dates on eBay', async () => {
  const htmlFetch: typeof fetch = () =>
    Promise.resolve(new Response('<html>502</html>', { status: 200 }));
  const badJsonEbay = createEbayAdapter({ fetchImpl: htmlFetch });
  await expect(badJsonEbay.listingPort!.getRemoteState('tok', 'off-1')).rejects.toThrow(
    ConnectorPlatformError,
  );
  await expect(
    badJsonEbay.orderSyncPort!.fetchRecentOrders('tok', new Date('invalid')),
  ).rejects.toThrow(ValidationError);
});
