import { expect, it } from 'vitest';
import { createReverbAdapter } from '../../src/adapters/reverb.js';
import { jsonRes, makeStubFetch, SAMPLE_PAYLOAD } from './adapterFixtures.js';

function reverbReply(method: string, url: string): Response {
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
}

const reverb = createReverbAdapter({ sandbox: false, fetchImpl: makeStubFetch(reverbReply) });

it('manages Reverb listings and remote state', async () => {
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
});

it('pushes Reverb native rules, works the offer API and fetches orders', async () => {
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

it('drops NaN and fractional Reverb offers and clamps negative order amounts to zero', async () => {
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
});
