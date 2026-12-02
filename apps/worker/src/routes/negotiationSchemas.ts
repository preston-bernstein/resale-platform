import { z } from 'zod';

const MAX_RATIONALE_LEN = 400;

export const LIST_OFFERS_SCHEMA = {
  operationId: 'listOffers',
  tags: ['Negotiation'],
  description: 'Lists offer threads with computed Assisted Decision Cards (net payout & profit).',
  querystring: z.object({
    onlyActive: z.coerce.boolean().default(true),
  }),
};

export const GET_OFFER_SCHEMA = {
  operationId: 'getOfferDetail',
  tags: ['Negotiation'],
  description:
    'Returns a single offer thread, its Assisted Decision Card, and immutable event log.',
  params: z.object({ threadId: z.string().uuid() }),
};

export const RESPOND_OFFER_SCHEMA = {
  operationId: 'respondToOffer',
  tags: ['Negotiation'],
  description:
    'Applies an Accept (with 1-of-1 reservation mutex), Counter (floor-guarded), or Decline decision using OCC.',
  params: z.object({ threadId: z.string().uuid() }),
  body: z.object({
    expectedVersion: z.number().int().min(1),
    decision: z.enum(['accept', 'counter', 'decline']),
    counterCents: z.number().int().nonnegative().optional(),
    rationale: z.string().max(MAX_RATIONALE_LEN).optional(),
  }),
};

export const LIST_RESERVATIONS_SCHEMA = {
  operationId: 'listReservations',
  tags: ['Reservations'],
  description: 'Lists active or historical 1-of-1 local pickup and payment hold reservations.',
  querystring: z.object({
    onlyActive: z.coerce.boolean().default(true),
  }),
};
