import { offerFromMessage, offerReply } from './localChatOffer.js';
import { questionReply } from './localChatQuestions.js';
import type { LocalChatDecision, LocalChatInput } from './localChatTypes.js';

export type { LocalChatAction, LocalChatDecision, LocalChatInput } from './localChatTypes.js';

const RISKY_PATTERNS: readonly RegExp[] = [
  /https?:\/\/|www\./i,
  /\b(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/,
  /\b(zelle|venmo|cash\s?app|paypal|gift\s?card|wire\s?transfer|western\s?union|bitcoin|crypto|usdt)\b/i,
  /\b(verification\s?code|google\s?voice|password|login)\b/i,
  /\S+@\S+\.\S+/,
];

/** Deterministic reply/offer policy for free-text Facebook Marketplace chats. */
export function evaluateLocalChatMessage(input: LocalChatInput): LocalChatDecision {
  const message = input.message.trim();
  if (message.length === 0) {
    return { action: 'manual_review', rationale: 'Empty buyer message.' };
  }
  if (RISKY_PATTERNS.some((pattern) => pattern.test(message))) {
    return {
      action: 'manual_review',
      rationale: 'Message contains a link, phone number, email or off-platform payment request.',
    };
  }
  const offer = offerFromMessage(message);
  if (offer) return offerReply(input, offer);
  const question = questionReply(input);
  if (question) return question;
  return {
    action: 'manual_review',
    rationale: 'No deterministic safe reply; needs operator review.',
  };
}
