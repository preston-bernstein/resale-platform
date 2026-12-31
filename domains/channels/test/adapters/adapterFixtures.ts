import { type AdapterListingPayload } from '../../src/types.js';

export function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function makeStubFetch(
  handler: (method: string, url: string, body: string) => Response,
): typeof fetch {
  return async (input) => {
    const req = input as Request;
    const body = req.method === 'GET' || req.method === 'HEAD' ? '' : await req.text();
    return handler(req.method, req.url, body);
  };
}

export const SAMPLE_PAYLOAD: AdapterListingPayload = {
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
