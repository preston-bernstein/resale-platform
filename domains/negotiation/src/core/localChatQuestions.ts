import type { LocalChatDecision, LocalChatInput } from './localChatTypes.js';

const SHIPPING_RE = /\b(ship|shipping|deliver|delivery|mail|postage|ups|fedex|usps)\b/i;
const AVAILABILITY_RE =
  /\b(still available|is (?:this|it) available|still for sale|is this still|available\?)\b/i;
const PICKUP_RE = /\b(pick ?up|pickup|where|location|meet|what time|when can i|address)\b/i;
const CONDITION_RE = /\b(condition|damage|scratches?|working|works|flaws?|wear)\b/i;
const HOLD_RE = /\b(hold|reserve)\b/i;
const MAX_REPLY_CHARS = 240;

function reply(text: string, rationale: string): LocalChatDecision {
  return {
    action: 'reply',
    replyText: text.length > MAX_REPLY_CHARS ? text.slice(0, MAX_REPLY_CHARS).trim() : text,
    rationale,
  };
}

function conditionReply(input: LocalChatInput): LocalChatDecision {
  const condition = input.conditionLabel?.trim() ?? 'as described in the listing';
  return reply(
    `It's ${condition}. Let me know if you have a specific question.`,
    'Condition question answered from listing copy.',
  );
}

export function questionReply(input: LocalChatInput): LocalChatDecision | null {
  const message = input.message;
  if (AVAILABILITY_RE.test(message)) {
    return reply(
      "Yes, it's still available. Are you able to meet for local cash pickup?",
      'Availability question answered from listing state.',
    );
  }
  if (CONDITION_RE.test(message)) return conditionReply(input);
  if (HOLD_RE.test(message)) {
    return reply(
      "I can't hold it without a confirmed pickup time. What day and time works for you?",
      'No unconditional hold promised.',
    );
  }
  if (SHIPPING_RE.test(message)) {
    return reply(
      'This is local pickup only. I can meet at a public place for local cash.',
      'Shipping request declined; local pickup only.',
    );
  }
  if (PICKUP_RE.test(message)) {
    return reply(
      'I can meet at a public place for local cash pickup. What day and time works?',
      'Pickup question answered without revealing a private address.',
    );
  }
  return null;
}
