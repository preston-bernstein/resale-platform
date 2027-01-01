import { expect, it } from 'vitest';
import {
  areRulesInSync,
  computeDesiredNativeRules,
  resolveRuleSyncStatus,
  toRuleSnapshot,
} from './nativeRules.js';

const BOUNDS = { askCents: 10_000, autoAcceptCents: 9_500, floorCents: 7_450 };
const NONE = {
  autoAcceptCents: null,
  autoDeclineCents: null,
  maxDiscountPct: null,
};

it.each([
  ['ebay', 'api_push', { ...NONE, autoAcceptCents: 9_500, autoDeclineCents: 7_450 }],
  ['discogs', 'api_push', NONE],
  ['reverb', 'api_push', NONE],
  ['mercari', 'assisted_hint', { ...NONE, autoDeclineCents: 7_450 }],
  ['etsy', 'assisted_hint', { ...NONE, maxDiscountPct: 25 }],
] as const)('builds the %s rules with offers on', (channel, supportMode, values) => {
  expect(computeDesiredNativeRules(channel, true, BOUNDS)).toEqual({
    channel,
    offersEnabled: true,
    supportMode,
    ...values,
  });
});

it.each([
  ['ebay', NONE],
  ['discogs', NONE],
  ['reverb', NONE],
  ['mercari', NONE],
  ['etsy', { ...NONE, maxDiscountPct: 0 }],
] as const)('builds the %s rules with offers off', (channel, values) => {
  const rules = computeDesiredNativeRules(channel, false, BOUNDS);
  expect(rules).toMatchObject({ channel, offersEnabled: false, ...values });
});

it('turns Discogs offers off when the floor reaches the ask', () => {
  const flat = { ...BOUNDS, floorCents: BOUNDS.askCents };
  expect(computeDesiredNativeRules('discogs', true, flat).offersEnabled).toBe(false);
});

it('marks a channel without native rules as unsupported', () => {
  expect(computeDesiredNativeRules('craigslist', true, BOUNDS)).toEqual({
    channel: 'craigslist',
    offersEnabled: false,
    supportMode: 'unsupported',
    ...NONE,
  });
});

it('fills a partial snapshot and keeps given values', () => {
  expect(toRuleSnapshot({})).toEqual({ offersEnabled: false, ...NONE });
  const full = {
    offersEnabled: true,
    autoAcceptCents: 3,
    autoDeclineCents: 2,
    maxDiscountPct: 1,
  };
  expect(toRuleSnapshot(full)).toEqual(full);
});

it('is in sync only when every rule value matches', () => {
  const desired = computeDesiredNativeRules('ebay', true, BOUNDS);
  const applied = toRuleSnapshot(desired);
  expect(areRulesInSync(applied, desired)).toBe(true);
  expect(areRulesInSync(null, desired)).toBe(false);
  expect(areRulesInSync(undefined, desired)).toBe(false);
  for (const change of [
    { offersEnabled: false },
    { autoAcceptCents: 1 },
    { autoDeclineCents: 1 },
    { maxDiscountPct: 1 },
  ]) {
    expect(areRulesInSync({ ...applied, ...change }, desired)).toBe(false);
  }
});

it.each([
  ['unsupported', true, 'unsupported'],
  ['api_push', true, 'in_sync'],
  ['assisted_hint', true, 'in_sync'],
  ['assisted_hint', false, 'awaiting_manual'],
  ['api_push', false, 'pending_push'],
] as const)('resolves %s with match %s to %s', (mode, matches, status) => {
  expect(resolveRuleSyncStatus(mode, matches)).toBe(status);
});
