import { z } from 'zod';

// WHY: a marketplace payload is external data. A field that does not parse counts as absent.
const text = z.string().trim().min(1).optional().catch(undefined);
const cents = z.number().int().nonnegative().optional().catch(undefined);

export const salePayload = z.object({
  salePriceCents: cents,
  saleDate: text,
  externalOrderRef: text,
});
export const offerPayload = z.object({
  channelListingId: text,
  buyerOfferCents: cents,
  estimatedNetCents: cents,
  externalThreadId: text,
  buyerHandle: text,
  buyerMessage: text,
});

export const itemPayload = z.object({ itemId: text, itemTitle: text });
