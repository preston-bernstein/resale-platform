import type { BindingMode, ChannelId, NegotiationLevel } from '#product/coreTypes.js';

export type { BindingMode, NegotiationLevel };

export type CounterStrategy = 'midpoint' | 'fixed_step_pct' | 'firm_at_auto_accept' | 'manual';

export interface NegotiationPolicy {
  offersEnabled: boolean;
  autoAcceptEnabled: boolean;
  autoDeclineEnabled: boolean;
  autoCounterEnabled: boolean;
  proactiveOffersEnabled: boolean;
  counterStrategy: CounterStrategy;
  maxCounterRounds: number;
  staleDaysFloorRelaxBps: number;
}

export interface ChannelNegotiationProfile {
  channel: ChannelId;
  level: NegotiationLevel;
  supportsCounter: boolean;
  bindingMode: BindingMode;
}

export type OfferDecision =
  | { action: 'accept'; rationale: string; estimatedNetCents: number }
  | { action: 'counter'; counterCents: number; rationale: string; estimatedNetCents: number }
  | { action: 'decline'; rationale: string; estimatedNetCents: number }
  | {
      action: 'manual_review';
      rationale: string;
      estimatedNetCents: number;
      suggestedCounterCents?: number | undefined;
    };

export type ReservationKind = 'api_accept_inflight' | 'payment_pending' | 'local_pickup';
