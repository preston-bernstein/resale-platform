import { z } from 'zod';
import { amount, maybe, number, text, wireId } from './wireTypes.js';

export const ebayPublishSchema = z.object({ listingId: maybe(wireId) });
export const ebayOfferCreatedSchema = z.object({ offerId: maybe(wireId) });
export const ebayRemoteOfferSchema = z.object({
  status: text,
  availableQuantity: number,
  pricingSummary: maybe(z.object({ price: maybe(z.object({ value: amount })) })),
});

export const etsyListingCreatedSchema = z.object({ listing_id: maybe(wireId), url: text });
export const etsyRemoteListingSchema = z.object({
  state: text,
  price: maybe(z.object({ amount: number, divisor: number })),
});

export const discogsListingCreatedSchema = z.object({ listing_id: maybe(wireId) });
export const discogsRemoteListingSchema = z.object({
  status: text,
  price: maybe(z.object({ value: number })),
});

export const reverbListingCreatedSchema = z.object({
  listing: maybe(
    z.object({
      id: maybe(wireId),
      _links: maybe(z.object({ web: maybe(z.object({ href: text })) })),
    }),
  ),
});
export const reverbRemoteListingSchema = z.object({
  state: maybe(z.object({ slug: text })),
  price: maybe(z.object({ amount_cents: number })),
});
