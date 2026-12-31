import { expect, it } from 'vitest';
import { createDiscogsAdapter } from '../../src/adapters/discogs.js';
import { createEtsyAdapter } from '../../src/adapters/etsy.js';
import { jsonRes, makeStubFetch, SAMPLE_PAYLOAD } from './adapterFixtures.js';

it('rejects Discogs and Etsy adapters built with invalid config', () => {
  expect(() => createDiscogsAdapter({ userAgent: 'bad' })).toThrow(/DISCOGS_USER_AGENT/);
  expect(() => createEtsyAdapter({ apiKey: '', shopId: '1' })).toThrow(/ETSY_API_KEY/);
});

function discogsReply(method: string, url: string): Response {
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
}

const discogs = createDiscogsAdapter({
  userAgent: 'ResalePlatform/1.0',
  fetchImpl: makeStubFetch(discogsReply),
});

it('manages Discogs listings and remote state', async () => {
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
});

it('pushes Discogs native rules and fetches only recent orders', async () => {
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
});

function etsyReply(method: string, url: string): Response {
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
}

const etsy = createEtsyAdapter({
  apiKey: 'k:s',
  shopId: 'shop1',
  fetchImpl: makeStubFetch(etsyReply),
});

it('manages Etsy listings and remote state', async () => {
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
});

it('fetches Etsy paid receipts as orders', async () => {
  const etsyOrders = await etsy.orderSyncPort!.fetchRecentOrders(
    'tok',
    new Date('2025-11-01T00:00:00Z'),
  );
  expect(etsyOrders).toHaveLength(1);
  expect(etsyOrders[0]!.salePriceCents).toBe(4995);
});

it('rejects an invalid Etsy taxonomy id and tolerates a NaN receipt timestamp', async () => {
  const etsyBadTax = createEtsyAdapter({
    apiKey: 'k:s',
    shopId: '1',
    fetchImpl: () =>
      Promise.resolve(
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
      ),
  });
  await expect(
    etsyBadTax.listingPort!.createListing('tok', {
      ...SAMPLE_PAYLOAD,
      categorySpecific: { taxonomy_id: 'not-a-num' },
    }),
  ).rejects.toThrow(/INVALID_TAXONOMY_ID/);
  const etsyRes = await etsyBadTax.orderSyncPort!.fetchRecentOrders('tok', new Date());
  expect(etsyRes[0]!.saleDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});
