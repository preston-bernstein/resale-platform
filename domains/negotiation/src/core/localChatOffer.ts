import { formatUsd } from '#generic/money/money.js';
import type { NegotiationPolicy, OfferDecision } from '../types.js';
import type { LocalChatDecision, LocalChatInput, OfferExtraction } from './localChatTypes.js';
import { evaluateOffer } from './policyEngine.js';

const OFFER_CONTEXT_RE =
  /\b(offer|would you take|can you do|how about|i'?ll give|i can do|take)\b/i;
const MONEY_RE =
  /\$\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)|([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:dollars?|usd|bucks?)\b/gi;
const SHIPPING_RE = /\b(ship|shipping|deliver|delivery|mail|postage|ups|fedex|usps)\b/i;

function parseAmount(raw: string): number | null {
  const clean = Number(raw.replaceAll(',', ''));
  if (!Number.isFinite(clean) || clean < 0) return null;
  const cents = Math.round(clean * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function amountsIn(message: string): Set<number> {
  const values = new Set<number>();
  for (const match of message.matchAll(MONEY_RE)) {
    const cents = parseAmount(match[1] ?? match[2] ?? '');
    if (cents !== null) values.add(cents);
  }
  return values;
}

export function offerFromMessage(message: string): OfferExtraction | null {
  const values = amountsIn(message);
  if (values.size === 0 && OFFER_CONTEXT_RE.test(message)) {
    const stand = /\b([0-9]{1,6})\b/.exec(message)?.[1];
    const cents = stand ? parseAmount(stand) : null;
    if (cents !== null) values.add(cents);
  }
  if (values.size === 0) return null;
  return { cents: [...values][0] ?? 0, ambiguous: values.size > 1 };
}

function policyFor(input: LocalChatInput): NegotiationPolicy {
  return {
    offersEnabled: true,
    autoAcceptEnabled: input.autoAcceptEnabled ?? input.autoAcceptCents !== null,
    autoDeclineEnabled: input.autoDeclineEnabled ?? true,
    autoCounterEnabled: input.autoCounterEnabled ?? input.floorCents < input.askCents,
    proactiveOffersEnabled: false,
    counterStrategy: input.counterStrategy ?? 'midpoint',
    maxCounterRounds: input.maxCounterRounds ?? 1,
    staleDaysFloorRelaxBps: 0,
  };
}

function acceptDecision(offerCents: number, rationale: string): LocalChatDecision {
  return {
    action: 'accept',
    offerCents,
    replyText: `Deal at ${formatUsd(offerCents)} cash! When can you meet for pickup?`,
    rationale,
  };
}

function counterDecision(offerCents: number, counterCents: number, rationale: string) {
  return {
    action: 'counter' as const,
    offerCents,
    counterCents,
    replyText: `Thanks for the offer. Lowest I can do for local cash pickup is ${formatUsd(counterCents)}.`,
    rationale,
  };
}

function declineDecision(
  offerCents: number,
  floorCents: number,
  rationale: string,
): LocalChatDecision {
  return {
    action: 'decline',
    offerCents,
    replyText: `Thanks, but I can't go below ${formatUsd(floorCents)} on this one.`,
    rationale,
  };
}

function fromOfferDecision(
  decision: OfferDecision,
  input: LocalChatInput,
  offerCents: number,
): LocalChatDecision {
  if (decision.action === 'accept') return acceptDecision(offerCents, decision.rationale);
  if (decision.action === 'counter') {
    return counterDecision(offerCents, decision.counterCents, decision.rationale);
  }
  if (decision.action === 'decline') {
    return declineDecision(offerCents, input.floorCents, decision.rationale);
  }
  return { action: 'manual_review', offerCents, rationale: decision.rationale };
}

export function offerReply(input: LocalChatInput, offer: OfferExtraction): LocalChatDecision {
  if (offer.ambiguous) {
    return { action: 'manual_review', rationale: 'Buyer message has multiple price amounts.' };
  }
  if (SHIPPING_RE.test(input.message)) {
    return { action: 'manual_review', rationale: 'Offer mentions shipping; local cash only.' };
  }
  const evaluated = evaluateOffer({
    channel: 'fb_marketplace',
    buyerOfferCents: offer.cents,
    buyerMessage: null,
    roundCount: input.roundCount ?? 1,
    bounds: {
      askCents: input.askCents,
      floorCents: input.floorCents,
      autoAcceptCents: input.autoAcceptCents,
    },
    policy: policyFor(input),
  });
  if (!evaluated.ok) {
    return { action: 'manual_review', offerCents: offer.cents, rationale: evaluated.error.message };
  }
  return fromOfferDecision(evaluated.value, input, offer.cents);
}
