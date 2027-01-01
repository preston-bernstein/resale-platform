import { formatDollarsPlain } from '#generic/money/money.js';
import type {
  NormalizedInboundOffer,
  NormalizedOrder,
  OfferApiPort,
  OrderSyncPort,
} from '../types.js';
import {
  assertValidSinceDate,
  type ChannelHttpClient,
  parseValidDate,
  toIsoDateOnly,
} from './httpClient.js';
import { reverbOffersSchema, reverbOrdersSchema } from './salesSchemas.js';

export const reverbPrice = (cents: number) => ({
  amount: formatDollarsPlain(cents),
  currency: 'USD',
});

export function buildReverbOfferPort(reverb: ChannelHttpClient): OfferApiPort {
  return {
    listOpenOffers: (token) => listOpenReverbOffers(reverb, token),
    async acceptOffer(token, id) {
      await reverb.send(token, 'POST', `/offers/${encodeURIComponent(id)}/accept`);
    },
    async declineOffer(token, id) {
      await reverb.send(token, 'POST', `/offers/${encodeURIComponent(id)}/decline`);
    },
    async counterOffer(token, id, counterCents) {
      await reverb.send(token, 'POST', `/offers/${encodeURIComponent(id)}/counter`, {
        price: reverbPrice(counterCents),
      });
    },
  };
}

export function buildReverbOrderSyncPort(reverb: ChannelHttpClient): OrderSyncPort {
  return {
    async fetchRecentOrders(token, since): Promise<NormalizedOrder[]> {
      assertValidSinceDate(since);
      const data = await reverb.jsonOrNull(
        token,
        `/my/orders/selling/all?updated_start_date=${encodeURIComponent(since.toISOString())}`,
        reverbOrdersSchema,
      );
      return (data?.orders ?? []).map((o) => {
        const rawCents = o.amount_product?.amount_cents;
        return {
          externalOrderId: o.order_number,
          externalListingId: String(o.product_id),
          salePriceCents:
            Number.isSafeInteger(rawCents) && (rawCents as number) >= 0 ? (rawCents as number) : 0,
          saleDate: toIsoDateOnly(o.created_at),
          paid: ['paid', 'shipped', 'picked_up', 'received'].includes(o.status),
        };
      });
    },
  };
}

async function listOpenReverbOffers(
  reverb: ChannelHttpClient,
  token: string,
): Promise<NormalizedInboundOffer[]> {
  const data = await reverb.jsonOrNull(token, '/my/offers', reverbOffersSchema);
  const normalized: NormalizedInboundOffer[] = [];
  for (const o of data?.offers ?? []) {
    const amountCents = o.price?.amount_cents;
    if (!Number.isSafeInteger(amountCents) || (amountCents as number) < 0) continue;
    normalized.push({
      externalOfferId: String(o.id),
      externalListingId: String(o.listing_id),
      buyerHandle: o.buyer_name ?? 'reverb_buyer',
      buyerOfferCents: amountCents as number,
      buyerMessage: o.message ?? null,
      expiresAt: parseValidDate(o.expires_at),
    });
  }
  return normalized;
}
