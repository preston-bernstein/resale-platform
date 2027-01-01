import type { CounterStrategy } from '../types.js';

export type LocalChatAction = 'reply' | 'accept' | 'counter' | 'decline' | 'manual_review';

export interface LocalChatDecision {
  action: LocalChatAction;
  replyText?: string | undefined;
  offerCents?: number | undefined;
  counterCents?: number | undefined;
  rationale: string;
}

export interface LocalChatInput {
  message: string;
  askCents: number;
  floorCents: number;
  autoAcceptCents: number | null;
  roundCount?: number | undefined;
  maxCounterRounds?: number | undefined;
  autoAcceptEnabled?: boolean | undefined;
  autoCounterEnabled?: boolean | undefined;
  autoDeclineEnabled?: boolean | undefined;
  counterStrategy?: CounterStrategy | undefined;
  conditionLabel?: string | undefined;
}

export interface OfferExtraction {
  cents: number;
  ambiguous: boolean;
}
