import { configure } from 'safe-stable-stringify';
import { computeDiscountBps, DEFAULT_MAX_DISCOUNT_BPS } from '#generic/money/money.js';
import { isNullish } from '#generic/nullish.js';
import type { ChannelId } from '#product/coreTypes.js';
import type { ChannelPriceBounds } from './policyBounds.js';

const stableStringify = configure({ deterministic: true });

export interface DesiredNativeRules {
  channel: ChannelId;
  offersEnabled: boolean;
  autoAcceptCents: number | null;
  autoDeclineCents: number | null;
  maxDiscountPct: number | null;
  supportMode: 'api_push' | 'assisted_hint' | 'unsupported';
}

export interface AppliedRulesSnapshot {
  offersEnabled?: boolean;
  autoAcceptCents?: number | null;
  autoDeclineCents?: number | null;
  maxDiscountPct?: number | null;
}

type RuleBuilder = (offersEnabled: boolean, bounds: ChannelPriceBounds) => DesiredNativeRules;

const BASE_NULL_RULES = {
  autoAcceptCents: null,
  autoDeclineCents: null,
  maxDiscountPct: null,
} as const;

const NATIVE_RULE_BUILDERS: Partial<Record<ChannelId, RuleBuilder>> = {
  ebay: (offersEnabled, bounds) => ({
    channel: 'ebay',
    offersEnabled,
    autoAcceptCents: offersEnabled ? bounds.autoAcceptCents : null,
    autoDeclineCents: offersEnabled ? bounds.floorCents : null,
    maxDiscountPct: null,
    supportMode: 'api_push',
  }),
  discogs: (offersEnabled, bounds) => ({
    channel: 'discogs',
    offersEnabled: offersEnabled && bounds.floorCents < bounds.askCents,
    ...BASE_NULL_RULES,
    supportMode: 'api_push',
  }),
  reverb: (offersEnabled) => ({
    channel: 'reverb',
    offersEnabled,
    ...BASE_NULL_RULES,
    supportMode: 'api_push',
  }),
  mercari: (offersEnabled, bounds) => ({
    channel: 'mercari',
    offersEnabled,
    autoAcceptCents: null,
    autoDeclineCents: offersEnabled ? bounds.floorCents : null,
    maxDiscountPct: null,
    supportMode: 'assisted_hint',
  }),
  etsy: (offersEnabled, bounds) => ({
    channel: 'etsy',
    offersEnabled,
    autoAcceptCents: null,
    autoDeclineCents: null,
    maxDiscountPct: offersEnabled
      ? Math.floor(
          computeDiscountBps(bounds.askCents, bounds.floorCents, DEFAULT_MAX_DISCOUNT_BPS) / 100,
        )
      : 0,
    supportMode: 'assisted_hint',
  }),
};

/**
 * Computes exact Level 0 native rules for a marketplace ("closest to the service").
 */
export function computeDesiredNativeRules(
  channel: ChannelId,
  offersEnabled: boolean,
  bounds: ChannelPriceBounds,
): DesiredNativeRules {
  const builder = NATIVE_RULE_BUILDERS[channel];
  return builder
    ? builder(offersEnabled, bounds)
    : { channel, offersEnabled: false, ...BASE_NULL_RULES, supportMode: 'unsupported' };
}

export function toRuleSnapshot(r: AppliedRulesSnapshot) {
  return {
    offersEnabled: Boolean(r.offersEnabled),
    autoAcceptCents: r.autoAcceptCents ?? null,
    autoDeclineCents: r.autoDeclineCents ?? null,
    maxDiscountPct: r.maxDiscountPct ?? null,
  };
}

export function areRulesInSync(
  applied: AppliedRulesSnapshot | null | undefined,
  desired: DesiredNativeRules,
): boolean {
  return (
    !isNullish(applied) &&
    stableStringify(toRuleSnapshot(applied)) === stableStringify(toRuleSnapshot(desired))
  );
}

export function resolveRuleSyncStatus(
  supportMode: DesiredNativeRules['supportMode'],
  alreadyMatches: boolean,
): string {
  if (supportMode === 'unsupported') return 'unsupported';
  if (alreadyMatches) return 'in_sync';
  return supportMode === 'assisted_hint' ? 'awaiting_manual' : 'pending_push';
}
