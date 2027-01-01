import { describe, expect, it } from 'vitest';
import type { ImageStoragePort } from '#generic/images/imageSanitizer.js';
import { createFakeSidecar, type FakeSidecarOptions } from '#test/fakeSidecar.js';
import { createAutomatedListingPort } from '../../src/automation/automatedConnector.js';
import { createSidecarClient } from '../../src/automation/sidecarClient.js';
import type { AutomationReport, RunPolicy } from '../../src/core/automationPolicy.js';
import { AUTOMATION_RECIPES } from '../../src/core/automationRecipes.js';
import { AUTOMATED_CHANNELS, type AutomatedChannel } from '../../src/core/automationRecipeTypes.js';
import type { AdapterListingPayload } from '../../src/types.js';
import {
  ConnectorError,
  ConnectorPlatformError,
  ConnectorRateLimitedError,
} from '../../src/types.js';

const LIVE: RunPolicy = { interact: true, submit: true };
const DRY: RunPolicy = { interact: true, submit: false };
const NAV_ONLY: RunPolicy = { interact: false, submit: false };

const PAYLOAD: AdapterListingPayload = {
  itemId: '11111111-1111-4111-8111-111111111111',
  title: 'Blue Jacket',
  description: 'Barely worn',
  conditionLabel: 'Good',
  priceCents: 4500,
  photoKeys: ['k1', 'k2'],
};

const photos: ImageStoragePort = {
  put: () => Promise.resolve({ sizeBytes: 0 }),
  get: (key) => Promise.resolve(key === 'missing' ? null : Buffer.from(`bytes-${key}`)),
  delete: () => Promise.resolve(),
};

function setup(channel: AutomatedChannel, policy: RunPolicy, sidecar: FakeSidecarOptions = {}) {
  const fake = createFakeSidecar(sidecar);
  const reports: AutomationReport[] = [];
  const port = createAutomatedListingPort({
    channel,
    client: createSidecarClient({ channel, baseUrl: 'http://sidecar.test', fetchImpl: fake.fetch }),
    profile: { userDataDir: `/profiles/t/${channel}`, namespace: `t-${channel}` },
    policy,
    photos,
    sleep: () => Promise.resolve(),
    onReport: (r) => reports.push(r),
  });
  return { fake, port, reports };
}

const clicks = (fake: ReturnType<typeof createFakeSidecar>) =>
  fake.calls.filter((c) => c.path.endsWith('/click')).map((c) => c.body?.['selector']);

describe('createListing', () => {
  it('runs every step including submit when live and returns the new id and url', async () => {
    const recipe = AUTOMATION_RECIPES.poshmark;
    const { fake, port, reports } = setup('poshmark', LIVE, {
      urlAfterClick: 'https://poshmark.com/listing/Blue-Jacket-abc123?x=1',
    });
    const result = await port.createListing('', PAYLOAD);
    expect(result.externalListingId).toBe('Blue-Jacket-abc123');
    expect(result.externalUrl).toBe('https://poshmark.com/listing/Blue-Jacket-abc123');
    expect(reports[0]).toMatchObject({ mode: 'live', submitted: true, operation: 'create' });
    const submitSelector = recipe.operations.create?.find((s) => s.submit)?.selector;
    expect(clicks(fake)).toContain(submitSelector);
    expect(fake.openContexts.size).toBe(0);
    expect(fake.calls.find((c) => c.path.endsWith('/upload'))?.body?.['files']).toHaveLength(2);
  });

  it('stops before the submit click in a dry run and records the plan', async () => {
    const recipe = AUTOMATION_RECIPES.poshmark;
    const { fake, port, reports } = setup('poshmark', DRY);
    const result = await port.createListing('', PAYLOAD);
    expect(result.externalListingId).toBe(`dryrun:${PAYLOAD.itemId}`);
    const submitSelector = recipe.operations.create?.find((s) => s.submit)?.selector;
    expect(clicks(fake)).not.toContain(submitSelector);
    const report = reports[0]!;
    expect(report).toMatchObject({ mode: 'dry_run', submitted: false });
    expect(report.steps.filter((s) => s.outcome === 'skipped_submit')).toHaveLength(1);
    expect(report.steps.at(-1)?.outcome).toBe('skipped_submit');
    expect(fake.openContexts.size).toBe(0);
  });

  it('only navigates when there is no session', async () => {
    const { fake, port, reports } = setup('mercari', NAV_ONLY);
    await port.createListing('', PAYLOAD);
    expect(fake.calls.some((c) => /\/(fill|click|upload)$/.test(c.path))).toBe(false);
    const steps = reports[0]!.steps;
    expect(steps[0]?.outcome).toBe('done');
    expect(steps.slice(1).every((s) => s.outcome !== 'done')).toBe(true);
    expect(steps.some((s) => s.outcome === 'skipped_no_session')).toBe(true);
  });
});

describe('optional steps and challenge solving', () => {
  it('skips an optional step whose selector is missing and keeps going', async () => {
    const recipe = AUTOMATION_RECIPES.fb_marketplace;
    const aiSelector = recipe.operations.create?.find((s) => s.optional)?.selector ?? '';
    const { port, reports } = setup('fb_marketplace', DRY, { missingSelectors: [aiSelector] });
    await port.createListing('', PAYLOAD);
    const report = reports[0]!;
    expect(report.steps.some((s) => s.outcome === 'skipped_optional')).toBe(true);
    expect(report.steps.some((s) => s.outcome === 'failed')).toBe(false);
  });

  it('solves a challenge through the sidecar and continues when it clears', async () => {
    const recipe = AUTOMATION_RECIPES.depop;
    const home = recipe.operations.create?.[0]?.url ?? '';
    const { fake, port, reports } = setup('depop', LIVE, {
      challengeSolved: true,
      contentAfterSolve: 'clean page',
      pages: { [home]: { content: recipe.challengeMarkers[0] ?? 'challenge' } },
      urlAfterClick: 'https://www.depop.com/products/new-listing/',
    });
    await port.createListing('', PAYLOAD);
    expect(fake.calls.some((c) => c.path.endsWith('/solve-challenge'))).toBe(true);
    expect(reports[0]?.steps[0]?.challenge).toBe(false);
    expect(reports[0]?.submitted).toBe(true);
  });
});

describe('createListing failures', () => {
  it('records a failed step in a dry run instead of throwing', async () => {
    const recipe = AUTOMATION_RECIPES.depop;
    const titleSelector = recipe.operations.create?.find((s) => s.action === 'fill')?.selector;
    const { port, reports } = setup('depop', DRY, { missingSelectors: [titleSelector ?? ''] });
    await port.createListing('', PAYLOAD);
    const failed = reports[0]!.steps.filter((s) => s.outcome === 'failed');
    expect(failed).toHaveLength(1);
    expect(failed[0]?.error).toBeDefined();
  });

  it('throws when a step fails in live mode, after reporting and cleanup', async () => {
    const recipe = AUTOMATION_RECIPES.grailed;
    const titleSelector = recipe.operations.create?.find((s) => s.action === 'fill')?.selector;
    const { fake, port, reports } = setup('grailed', LIVE, {
      missingSelectors: [titleSelector ?? ''],
    });
    await expect(port.createListing('', PAYLOAD)).rejects.toThrow(ConnectorPlatformError);
    expect(reports).toHaveLength(1);
    expect(fake.openContexts.size).toBe(0);
  });

  it('fails when a photo key has no stored image', async () => {
    const { fake, port } = setup('poshmark', LIVE);
    await expect(port.createListing('', { ...PAYLOAD, photoKeys: ['missing'] })).rejects.toThrow(
      /photo/i,
    );
    expect(fake.openContexts.size).toBe(0);
  });
});

describe('bot walls and blocks', () => {
  const home = 'https://poshmark.com/create-listing';

  it('throws a platform error in live mode when a bot wall shows', async () => {
    const { port } = setup('poshmark', LIVE, {
      pages: { [home]: { status: 200, content: 'Access Denied - verify you are human' } },
    });
    await expect(port.createListing('', PAYLOAD)).rejects.toMatchObject({ code: 'BOT_WALL' });
  });

  it('records the wall and stops in a dry run', async () => {
    const { port, reports } = setup('poshmark', DRY, {
      pages: { [home]: { status: 403, content: 'Access Denied' } },
    });
    await port.createListing('', PAYLOAD);
    const first = reports[0]!.steps[0];
    expect(first).toMatchObject({ outcome: 'done', httpStatus: 403, botWall: true });
    expect(reports[0]!.steps.slice(1).every((s) => s.outcome === 'planned')).toBe(true);
  });

  it('maps HTTP 429 to a rate-limit error in live mode', async () => {
    const { port } = setup('poshmark', LIVE, { pages: { [home]: { status: 429, content: '' } } });
    await expect(port.createListing('', PAYLOAD)).rejects.toThrow(ConnectorRateLimitedError);
  });

  it('never stores page content in the report', async () => {
    const { port, reports } = setup('poshmark', DRY, {
      pages: { [home]: { status: 200, content: 'SECRET-PAGE-BODY' } },
    });
    await port.createListing('', PAYLOAD);
    expect(JSON.stringify(reports)).not.toContain('SECRET-PAGE-BODY');
  });
});

describe('update, pause, delist and remote state', () => {
  it('runs the price flow for a price patch and the details flow for text', async () => {
    const { port, reports } = setup('poshmark', LIVE);
    await port.updateListing('', 'abc', { priceCents: 3000 });
    await port.updateListing('', 'abc', { title: 'New title', description: 'New text' });
    expect(reports.map((r) => r.operation)).toEqual(['update_price', 'update_details']);
  });

  it('runs both flows when price and text change together', async () => {
    const { port, reports } = setup('mercari', LIVE);
    await port.updateListing('', 'abc', { priceCents: 100, title: 'x', description: 'y' });
    expect(reports.map((r) => r.operation)).toEqual(['update_price', 'update_details']);
  });

  it('does nothing for an empty patch', async () => {
    const { fake, port } = setup('mercari', LIVE);
    expect(await port.updateListing('', 'abc', {})).toEqual({ ok: true });
    expect(fake.calls).toHaveLength(0);
  });

  it('pauses where the marketplace supports it', async () => {
    const { port, reports } = setup('mercari', LIVE);
    expect(await port.pauseListing('', 'abc')).toEqual({ ok: true });
    expect(await port.resumeListing('', 'abc')).toEqual({ ok: true });
    expect(reports.map((r) => r.operation)).toEqual(['pause', 'resume']);
  });
});

describe('pause, delist and remote state', () => {
  it('refuses to pause where the marketplace has no pause', async () => {
    const { fake, port } = setup('depop', LIVE);
    const err = await port.pauseListing('', 'abc').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConnectorError);
    expect(err).toMatchObject({ code: 'UNSUPPORTED_OPERATION' });
    expect(fake.calls).toHaveLength(0);
  });

  it('delists and does not click the delist submit in a dry run', async () => {
    const live = setup('grailed', LIVE);
    await live.port.delist('', 'abc');
    const dry = setup('grailed', DRY);
    await dry.port.delist('', 'abc');
    expect(clicks(live.fake).length).toBeGreaterThan(clicks(dry.fake).length);
  });

  it('reads remote state from public markers', async () => {
    const url = 'https://poshmark.com/listing/abc';
    const sold = setup('poshmark', NAV_ONLY, { pages: { [url]: { content: 'Item is SOLD' } } });
    expect(await sold.port.getRemoteState('', 'abc')).toEqual({
      exists: true,
      status: 'sold',
      priceCents: null,
    });
    const gone = setup('poshmark', NAV_ONLY, { pages: { [url]: { status: 404, content: '' } } });
    expect(await gone.port.getRemoteState('', 'abc')).toMatchObject({
      exists: false,
      status: 'ended',
    });
    const live = setup('poshmark', NAV_ONLY, { pages: { [url]: { content: 'for sale' } } });
    expect(await live.port.getRemoteState('', 'abc')).toMatchObject({
      exists: true,
      status: 'active',
    });
  });
});

describe.each(AUTOMATED_CHANNELS)('%s dry run end to end', (channel) => {
  it('opens a profile context, stays on its own origin and never submits', async () => {
    const origin = AUTOMATION_RECIPES[channel].origin;
    const { fake, port, reports } = setup(channel, DRY);
    await port.createListing('', PAYLOAD);
    const created = fake.calls.find((c) => c.path === '/v1/contexts');
    expect(created?.body).toEqual({
      user_data_dir: `/profiles/t/${channel}`,
      namespace: `t-${channel}`,
    });
    const navigations = fake.calls.filter((c) => c.path.endsWith('/navigate'));
    expect(navigations.length).toBeGreaterThan(0);
    for (const nav of navigations) {
      expect(String(nav.body?.['url']).startsWith(origin)).toBe(true);
    }
    const submitSelector = AUTOMATION_RECIPES[channel].operations.create?.find(
      (s) => s.submit,
    )?.selector;
    expect(clicks(fake)).not.toContain(submitSelector);
    expect(reports[0]!.submitted).toBe(false);
    expect(fake.openContexts.size).toBe(0);
  });
});

describe.each(AUTOMATED_CHANNELS)('%s public page with captcha script text', (channel) => {
  it('does not treat reCAPTCHA markup in the page source as a challenge', async () => {
    const recipe = AUTOMATION_RECIPES[channel];
    const firstUrl = recipe.operations.create?.[0]?.url ?? '';
    const markup =
      '<style>.grecaptcha-badge{visibility:hidden}</style>{"recaptcha":{"site_key":"abc"}} captcha';
    const { port, reports } = setup(channel, DRY, {
      pages: { [firstUrl]: { status: 200, content: markup } },
    });
    await port.createListing('', PAYLOAD);
    const first = reports[0]!.steps[0];
    expect(first).toMatchObject({ outcome: 'done', botWall: false, challenge: false });
  });
});
