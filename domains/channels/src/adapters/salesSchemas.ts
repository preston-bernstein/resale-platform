import { z } from 'zod';
import { amount, listOf, maybe, number, text, wireId } from './wireTypes.js';

// WHY: one bad price drops that offer or zeroes that sale, as before. A missing ID fails the call.
const lenientCents = z.number().catch(Number.NaN);
const cents = maybe(z.object({ amount_cents: maybe(lenientCents) }));

export const ebayOffersSchema = z.object({
  offers: listOf(
    z.object({
      offerId: wireId,
      listingId: wireId,
      buyerUsername: text,
      priceCents: lenientCents,
      buyerMessage: text,
      expiresAt: text,
    }),
  ),
});
export const ebaySentOfferSchema = z.object({ offers: listOf(z.object({ offerId: wireId })) });
export const ebayOrdersSchema = z.object({
  orders: listOf(
    z.object({
      orderId: wireId,
      creationDate: text,
      orderPaymentStatus: text,
      lineItems: listOf(
        z.object({
          lineItemId: maybe(wireId),
          legacyItemId: maybe(wireId),
          total: maybe(z.object({ value: amount })),
        }),
      ),
    }),
  ),
});

export const etsyReceiptsSchema = z.object({
  results: listOf(
    z.object({
      receipt_id: wireId,
      is_paid: z.boolean(),
      create_timestamp: lenientCents,
      transactions: listOf(
        z.object({
          transaction_id: maybe(wireId),
          listing_id: wireId,
          price: maybe(z.object({ amount: z.number(), divisor: z.number() })),
        }),
      ),
    }),
  ),
});

export const discogsOrdersSchema = z.object({
  orders: listOf(
    z.object({
      id: wireId,
      status: z.string(),
      last_activity: text,
      items: listOf(z.object({ id: wireId, price: maybe(z.object({ value: number })) })),
    }),
  ),
});

export const reverbOrdersSchema = z.object({
  orders: listOf(
    z.object({
      order_number: wireId,
      product_id: wireId,
      status: z.string(),
      created_at: text,
      amount_product: cents,
    }),
  ),
});
export const reverbOffersSchema = z.object({
  offers: listOf(
    z.object({
      id: wireId,
      listing_id: wireId,
      buyer_name: text,
      price: cents,
      message: text,
      expires_at: text,
    }),
  ),
});
