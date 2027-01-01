import { describe, expect, it } from 'vitest';
import { unwrap, ValidationError } from '#generic/errors.js';
import { errorOf } from '#test/resultError.js';
import {
  buildListingVars,
  planOperation,
  planSteps,
  redactStep,
} from '../../src/core/automationPlanner.js';
import { decideRunPolicy, stepDisposition } from '../../src/core/automationPolicy.js';
import type { AutomationRecipe, RecipeStep } from '../../src/core/automationRecipeTypes.js';
import { ConnectorError } from '../../src/core/errors.js';

const RECIPE: AutomationRecipe = {
  channel: 'poshmark',
  verification: { status: 'unverified', note: 'test recipe' },
  origin: 'https://shop.example',
  botWallMarkers: ['access denied'],
  challengeMarkers: ['captcha'],
  loggedInMarkers: ['my closet'],
  listingIdPattern: '/listing/([A-Za-z0-9-]+)',
  listingUrl: 'https://shop.example/listing/{{listingId}}',
  pacing: { windowHours: 24, cap: 5 },
  probe: [{ id: 'home', action: 'navigate', url: 'https://shop.example/' }],
  login: [
    { id: 'open', action: 'navigate', url: 'https://shop.example/login' },
    { id: 'pw', action: 'fill', selector: '#pw', value: '{{password}}', sensitive: true },
  ],
  remoteState: { soldMarkers: ['sold'], endedMarkers: ['gone'] },
  operations: {
    create: [
      { id: 'open', action: 'navigate', url: 'https://shop.example/new' },
      { id: 'title', action: 'fill', selector: '#title', value: '{{title}}' },
      { id: 'go', action: 'click', selector: '#go', submit: true },
    ],
    delist: [{ id: 'open', action: 'navigate', url: 'https://shop.example/listing/{{listingId}}' }],
  },
};

describe('templates', () => {
  const fill = (value: string): RecipeStep[] => [
    { id: 'f', action: 'fill', selector: '#x', value },
  ];

  it('replaces every placeholder, also repeated ones', () => {
    const [step] = unwrap(planSteps(RECIPE, fill('{{a}}-{{b}}-{{a}}'), { a: '1', b: '2' }));
    expect(step?.value).toBe('1-2-1');
  });

  it('does not encode a typed value but encodes a url value', () => {
    const [typed] = unwrap(planSteps(RECIPE, fill('{{id}}'), { id: 'a b/c' }));
    expect(typed?.value).toBe('a b/c');
    const nav: RecipeStep[] = [
      { id: 'n', action: 'navigate', url: 'https://shop.example/x/{{id}}' },
    ];
    expect(unwrap(planSteps(RECIPE, nav, { id: 'a b/c' }))[0]?.url).toBe(
      'https://shop.example/x/a%20b%2Fc',
    );
  });

  it('throws on a missing variable and names it', () => {
    expect(errorOf(planSteps(RECIPE, fill('{{missing}}'), {})).message).toMatch(/missing/);
    expect(errorOf(planSteps(RECIPE, fill('{{missing}}'), {}))).toBeInstanceOf(ValidationError);
  });

  it('leaves text without placeholders alone', () => {
    expect(unwrap(planSteps(RECIPE, fill('plain'), {}))[0]?.value).toBe('plain');
  });

  it('never templates a selector', () => {
    const steps: RecipeStep[] = [{ id: 's', action: 'click', selector: '#{{id}}' }];
    expect(unwrap(planSteps(RECIPE, steps, { id: 'x' }))[0]?.selector).toBe('#{{id}}');
  });
});

describe('planSteps', () => {
  it('renders values, marks submit and keeps step order', () => {
    const plan = unwrap(planOperation(RECIPE, 'create', { title: 'Blue Jacket' }));
    expect(plan.map((s) => s.id)).toEqual(['open', 'title', 'go']);
    expect(plan[1]).toMatchObject({ action: 'fill', value: 'Blue Jacket', submit: false });
    expect(plan[2]).toMatchObject({ submit: true });
  });

  it('rejects a URL that leaves the recipe origin', () => {
    const bad: RecipeStep[] = [{ id: 'x', action: 'navigate', url: 'https://evil.example/' }];
    expect(errorOf(planSteps(RECIPE, bad, {})).message).toMatch(/recipe origin/);
  });

  it('rejects a non-https URL', () => {
    const bad: RecipeStep[] = [{ id: 'x', action: 'navigate', url: 'http://shop.example/' }];
    expect(errorOf(planSteps(RECIPE, bad, {}))).toBeInstanceOf(ValidationError);
  });

  it('rejects an unknown id that would escape the path', () => {
    const plan = unwrap(planOperation(RECIPE, 'delist', { listingId: '../../admin' }));
    expect(plan[0]?.url).toBe('https://shop.example/listing/..%2F..%2Fadmin');
  });

  it('throws a non-retryable error for an operation the recipe lacks', () => {
    let caught: unknown;
    try {
      unwrap(planOperation(RECIPE, 'pause', {}));
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ConnectorError);
    expect((caught as ConnectorError).code).toBe('UNSUPPORTED_OPERATION');
  });
});

describe('redactStep', () => {
  it('hides the value of a sensitive step only', () => {
    const [open, pw] = unwrap(planSteps(RECIPE, RECIPE.login, { password: 'hunter2' }));
    expect(redactStep(pw as never).value).toBe('<redacted>');
    expect(JSON.stringify(redactStep(pw as never))).not.toContain('hunter2');
    expect(redactStep(open as never).value).toBeUndefined();
  });

  it('keeps a normal value but drops the url query string', () => {
    const step = unwrap(
      planSteps(
        RECIPE,
        [{ id: 'a', action: 'navigate', url: 'https://shop.example/p?token=abc' }],
        {},
      ),
    )[0];
    expect(redactStep(step as never).url).toBe('https://shop.example/p');
  });
});

describe('buildListingVars', () => {
  it('formats the price in dollars and carries the text fields', () => {
    const vars = buildListingVars({
      itemId: 'i1',
      title: 'T',
      description: 'D',
      conditionLabel: 'Good',
      priceCents: 12050,
    });
    expect(vars).toMatchObject({
      title: 'T',
      description: 'D',
      condition: 'Good',
      price: '120.50',
      priceCents: '12050',
    });
  });
});

describe('decideRunPolicy', () => {
  it('goes live only with a session and the dry-run flag off', () => {
    expect(decideRunPolicy({ dryRun: false, hasSession: true })).toEqual({
      mode: 'live',
      reason: null,
      policy: { interact: true, submit: true },
    });
  });

  it('keeps interaction but blocks submit when the flag is on', () => {
    expect(decideRunPolicy({ dryRun: true, hasSession: true })).toEqual({
      mode: 'dry_run',
      reason: 'flag',
      policy: { interact: true, submit: false },
    });
  });

  it('allows navigation only when there is no session, whatever the flag', () => {
    for (const dryRun of [true, false]) {
      expect(decideRunPolicy({ dryRun, hasSession: false })).toEqual({
        mode: 'dry_run',
        reason: 'no_session',
        policy: { interact: false, submit: false },
      });
    }
  });
});

describe('stepDisposition', () => {
  const nav = unwrap(planSteps(RECIPE, RECIPE.probe, {}))[0] as never;
  const fill = unwrap(planOperation(RECIPE, 'create', { title: 't' }))[1] as never;
  const submit = unwrap(planOperation(RECIPE, 'create', { title: 't' }))[2] as never;
  const full = { interact: true, submit: true };

  it('runs everything under a full policy', () => {
    expect([nav, fill, submit].map((s) => stepDisposition(s, full))).toEqual(['run', 'run', 'run']);
  });

  it('stops at the submit step when submit is off', () => {
    const policy = { interact: true, submit: false };
    expect(stepDisposition(fill, policy)).toBe('run');
    expect(stepDisposition(submit, policy)).toBe('skip_submit');
  });

  it('stops at the first non-navigation step without interaction', () => {
    const policy = { interact: false, submit: false };
    expect(stepDisposition(nav, policy)).toBe('run');
    expect(stepDisposition(fill, policy)).toBe('skip_no_session');
    expect(stepDisposition(submit, policy)).toBe('skip_no_session');
  });
});
