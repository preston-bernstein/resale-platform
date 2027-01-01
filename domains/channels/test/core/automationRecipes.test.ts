import { describe, expect, it } from 'vitest';
import { unwrap } from '#generic/errors.js';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import { planOperation, planSteps } from '../../src/core/automationPlanner.js';
import { AUTOMATION_RECIPES, isAutomatedChannel } from '../../src/core/automationRecipes.js';
import { AUTOMATED_CHANNELS } from '../../src/core/automationRecipeTypes.js';

const VARS = {
  title: 'T',
  description: 'D',
  condition: 'Good',
  price: '10.00',
  priceCents: '1000',
  listingId: 'abc123',
  username: 'u',
  password: 'p',
};

describe.each(AUTOMATED_CHANNELS)('%s recipe', (channel) => {
  const recipe = AUTOMATION_RECIPES[channel];

  it('is labelled unverified against the live site', () => {
    expect(recipe.verification.status).toBe('unverified');
    expect(recipe.verification.note).toMatch(/not been verified/i);
  });

  it('matches a catalog channel that offers automated mode', () => {
    expect(recipe.channel).toBe(channel);
    expect(CHANNEL_CATALOG[channel].executionModes).toContain('automated');
  });

  it('uses an https origin', () => {
    expect(recipe.origin.startsWith('https://')).toBe(true);
  });

  it('plans every operation within its own origin', () => {
    for (const op of Object.keys(recipe.operations) as (keyof typeof recipe.operations)[]) {
      expect(planOperation(recipe, op, VARS).ok).toBe(true);
    }
    expect(planSteps(recipe, recipe.login, VARS).ok).toBe(true);
    expect(planSteps(recipe, recipe.probe, VARS).ok).toBe(true);
  });

  it('commits with exactly one submit step in create, update and delist', () => {
    for (const op of ['create', 'update_price', 'update_details', 'delist'] as const) {
      const plan = unwrap(planOperation(recipe, op, VARS));
      expect(plan.filter((s) => s.submit)).toHaveLength(1);
      expect(plan.at(-1)?.submit).toBe(true);
    }
  });
});

describe.each(AUTOMATED_CHANNELS)('%s recipe flows', (channel) => {
  const recipe = AUTOMATION_RECIPES[channel];

  it('starts every operation and the probe with a navigation', () => {
    for (const op of Object.keys(recipe.operations) as (keyof typeof recipe.operations)[]) {
      expect(unwrap(planOperation(recipe, op, VARS))[0]?.action).toBe('navigate');
    }
    expect(unwrap(planSteps(recipe, recipe.probe, VARS))[0]?.action).toBe('navigate');
  });

  it('marks the login password step sensitive', () => {
    const pw = unwrap(planSteps(recipe, recipe.login, VARS)).filter((s) => s.value === 'p');
    expect(pw.length).toBeGreaterThan(0);
    expect(pw.every((s) => s.sensitive)).toBe(true);
  });

  it('has a listing id pattern with one capture group', () => {
    expect(new RegExp(`${recipe.listingIdPattern}|`).exec('')?.length).toBe(2);
  });

  it('only offers pause when the catalog says the channel supports it', () => {
    expect(Boolean(recipe.operations.pause)).toBe(CHANNEL_CATALOG[channel].supportsPause);
  });
});

it('detects automated channels by key', () => {
  expect(isAutomatedChannel('poshmark')).toBe(true);
  expect(isAutomatedChannel('ebay')).toBe(false);
});
