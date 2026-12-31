import { dollarsToCents, formatDollarsPlain } from '#generic/money.js';
import { isNullish } from '#generic/nullish.js';
import type {
  NegotiationRulesPort,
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

const EBAY_WATCHER_OFFER_DAYS = 4;

export const ebayUsdAmount = (cents: number) => ({
  value: formatDollarsPlain(cents),
  currency: 'USD',
});

export const ebayOfferPath = (id: string) => `/sell/inventory/v1/offer/${encodeURIComponent(id)}`;

export function buildEbayRulesPort(ebay: ChannelHttpClient): NegotiationRulesPort {
  return {
    async pushNativeRules(token, id, rules) {
      const res = await ebay.send(token, 'PUT', ebayOfferPath(id), {
        listingPolicies: {
          bestOfferTerms: {
            bestOfferEnabled: rules.offersEnabled,
            ...(!isNullish(rules.autoAcceptCents)
              ? { autoAcceptPrice: ebayUsdAmount(rules.autoAcceptCents) }
              : {}),
            ...(!isNullish(rules.autoDeclineCents)
              ? { autoDeclinePrice: ebayUsdAmount(rules.autoDeclineCents) }
              : {}),
          },
        },
      });
      return { applied: res.ok };
    },
  };
}

async function listOpenEbayOffers(
  ebay: ChannelHttpClient,
  token: string,
): Promise<NormalizedInboundOffer[]> {
  const data = await ebay.jsonOrNull<{
    offers?: {
      offerId: string;
      listingId: string;
      buyerUsername?: string;
      priceCents: number;
      buyerMessage?: string;
      expiresAt?: string;
    }[];
  }>(token, '/sell/negotiation/v1/offers?status=PENDING');
  return (data?.offers ?? [])
    .filter((o) => Number.isSafeInteger(o.priceCents) && o.priceCents >= 0)
    .map((o) => ({
      externalOfferId: o.offerId,
      externalListingId: o.listingId,
      buyerHandle: o.buyerUsername ?? 'ebay_buyer',
      buyerOfferCents: o.priceCents,
      buyerMessage: o.buyerMessage ?? null,
      expiresAt: parseValidDate(o.expiresAt),
    }));
}

async function sendEbayProactiveOffer(
  ebay: ChannelHttpClient,
  token: string,
  listingId: string,
  offerPriceCents: number,
) {
  const json = await ebay.json<{ offers?: { offerId: string }[] }>(
    token,
    'POST',
    '/sell/negotiation/v1/send_offer_to_interested_buyers',
    {
      allowCounterOffer: true,
      offerDuration: { unit: 'DAY', value: EBAY_WATCHER_OFFER_DAYS },
      offeredItems: [{ listingId, price: ebayUsdAmount(offerPriceCents), quantity: 1 }],
    },
  );
  return { externalOfferId: json.offers?.[0]?.offerId ?? `ebay-proactive-${listingId}` };
}

export function buildEbayOfferPort(ebay: ChannelHttpClient): OfferApiPort {
  return {
    listOpenOffers: (token) => listOpenEbayOffers(ebay, token),
    async acceptOffer(token, id) {
      await ebay.send(token, 'POST', `/sell/negotiation/v1/offer/${encodeURIComponent(id)}/accept`);
    },
    async declineOffer(token, id) {
      await ebay.send(
        token,
        'POST',
        `/sell/negotiation/v1/offer/${encodeURIComponent(id)}/decline`,
      );
    },
    async counterOffer(token, id, counterCents) {
      await ebay.send(
        token,
        'POST',
        `/sell/negotiation/v1/offer/${encodeURIComponent(id)}/counter`,
        { price: ebayUsdAmount(counterCents) },
      );
    },
    sendProactiveOffer: (token, listingId, offerPriceCents) =>
      sendEbayProactiveOffer(ebay, token, listingId, offerPriceCents),
  };
}

export function buildEbayOrderSyncPort(ebay: ChannelHttpClient): OrderSyncPort {
  return {
    async fetchRecentOrders(token, since): Promise<NormalizedOrder[]> {
      assertValidSinceDate(since);
      const filter = encodeURIComponent(`lastmodifieddate:[${since.toISOString()}..]`);
      const data = await ebay.jsonOrNull<{
        orders?: {
          orderId: string;
          creationDate?: string;
          orderPaymentStatus?: string;
          lineItems?: {
            lineItemId?: string;
            legacyItemId?: string;
            total?: { value?: string };
          }[];
        }[];
      }>(token, `/sell/fulfillment/v1/order?filter=${filter}`);
      const out: NormalizedOrder[] = [];
      for (const o of data?.orders ?? []) {
        const saleDate = toIsoDateOnly(o.creationDate);
        for (const li of o.lineItems ?? []) {
          if (!li.legacyItemId) continue;
          out.push({
            externalOrderId: `${o.orderId}:${li.lineItemId ?? li.legacyItemId}`,
            externalListingId: li.legacyItemId,
            salePriceCents: dollarsToCents(li.total?.value) ?? 0,
            saleDate,
            paid: o.orderPaymentStatus === 'PAID',
          });
        }
      }
      return out;
    },
  };
}
