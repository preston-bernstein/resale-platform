import { describe, expect, it } from 'vitest';
import { createFakeSidecar } from '#test/fakeSidecar.js';
import { createSidecarClient } from '../../src/automation/sidecarClient.js';
import { withSidecarPage } from '../../src/automation/sidecarPage.js';
import {
  ConnectorNotConfiguredError,
  ConnectorPlatformError,
  ConnectorRateLimitedError,
} from '../../src/types.js';

const BASE = 'http://sidecar.test';

function make(options: Parameters<typeof createFakeSidecar>[0] = {}, token?: string) {
  const fake = createFakeSidecar(options);
  const client = createSidecarClient({
    channel: 'poshmark',
    baseUrl: BASE,
    token,
    fetchImpl: fake.fetch,
  });
  return { fake, client };
}

describe('createSidecarClient', () => {
  it('sends the profile options when it opens a context', async () => {
    const { fake, client } = make();
    const id = await client.createContext({ userDataDir: '/p/t/poshmark', namespace: 'ns' });
    expect(id).toBe('ctx-1');
    expect(fake.calls[0]?.body).toEqual({ user_data_dir: '/p/t/poshmark', namespace: 'ns' });
  });

  it('navigates, reads content and reports status', async () => {
    const { client } = make({
      pages: { 'https://a.test/': { status: 403, content: 'Access Denied' } },
    });
    const ctx = await client.createContext({ userDataDir: '/p', namespace: 'n' });
    const page = await client.createPage(ctx);
    expect(await client.navigate(page, 'https://a.test/')).toEqual({
      status: 403,
      url: 'https://a.test/',
    });
    expect(await client.content(page)).toBe('Access Denied');
  });

  it('fills, clicks and uploads', async () => {
    const { fake, client } = make({ urlAfterClick: 'https://a.test/listing/xyz' });
    const ctx = await client.createContext({ userDataDir: '/p', namespace: 'n' });
    const page = await client.createPage(ctx);
    await client.fill(page, '#t', 'hello');
    expect(await client.click(page, '#go')).toEqual({ url: 'https://a.test/listing/xyz' });
    const files = [{ name: 'a.jpg', mimeType: 'image/jpeg', bytes: Buffer.from('abc') }];
    expect(await client.upload(page, 'input', files)).toBe(1);
    const upload = fake.calls.find((c) => c.path.endsWith('/upload'));
    expect(upload?.body).toEqual({
      selector: 'input',
      files: [{ name: 'a.jpg', mime_type: 'image/jpeg', content_base64: 'YWJj' }],
    });
  });
});

it('solves challenges and starts, reads and stops network capture', async () => {
  const { fake, client } = make({
    challengeSolved: true,
    networkCapture: [
      {
        url: 'https://a.test/api/graphql',
        status: 200,
        contentType: 'application/json',
        capturedAt: '2026-12-01T00:00:00Z',
        body: '{"data":{}}',
      },
    ],
  });
  const ctx = await client.createContext({ userDataDir: '/p', namespace: 'n' });
  const page = await client.createPage(ctx);
  expect(await client.solveChallenge(page, 'none')).toEqual({
    kind: 'captcha',
    method: 'click',
    elapsedS: 0,
    attempts: 1,
  });
  expect(await client.startNetworkCapture(page, { urlPattern: '/api/graphql' })).toEqual({
    maxResponses: 100,
  });
  expect(await client.networkCapture(page)).toEqual({
    truncated: false,
    responses: [
      {
        url: 'https://a.test/api/graphql',
        status: 200,
        contentType: 'application/json',
        capturedAt: '2026-12-01T00:00:00Z',
        body: '{"data":{}}',
      },
    ],
  });
  await client.stopNetworkCapture(page);
  const captureStart = fake.calls.find(
    (c) => c.path.endsWith('/network-capture') && c.method === 'POST',
  );
  expect(captureStart?.body).toMatchObject({
    url_pattern: '/api/graphql',
    match_type: 'substring',
  });
});

describe('createSidecarClient errors', () => {
  it('sends the bearer token when one is set and maps 401 to not configured', async () => {
    const ok = make({ token: 's3cret' }, 's3cret');
    await ok.client.createContext({ userDataDir: '/p', namespace: 'n' });
    expect(ok.fake.calls[0]?.authorization).toBe('Bearer s3cret');
    const bad = make({ token: 's3cret' });
    await expect(bad.client.createContext({ userDataDir: '/p', namespace: 'n' })).rejects.toThrow(
      ConnectorNotConfiguredError,
    );
  });

  it('maps capacity, timeout and server failures to adapter errors', async () => {
    const capacity = make({ failRoute: { match: 'POST /v1/contexts', status: 429 } });
    await expect(
      capacity.client.createContext({ userDataDir: '/p', namespace: 'n' }),
    ).rejects.toThrow(ConnectorRateLimitedError);
    const timeout = make({ missingSelectors: ['#gone'] });
    const ctx = await timeout.client.createContext({ userDataDir: '/p', namespace: 'n' });
    const page = await timeout.client.createPage(ctx);
    await expect(timeout.client.fill(page, '#gone', 'x')).rejects.toMatchObject({
      code: 'SIDECAR_TIMEOUT',
    });
    const down = make({ failRoute: { match: 'POST /v1/contexts', status: 500 } });
    await expect(down.client.createContext({ userDataDir: '/p', namespace: 'n' })).rejects.toThrow(
      ConnectorPlatformError,
    );
  });

  it('rejects an unsolved challenge as a sidecar rejection', async () => {
    const { client } = make();
    const ctx = await client.createContext({ userDataDir: '/p', namespace: 'n' });
    const page = await client.createPage(ctx);
    await expect(client.solveChallenge(page)).rejects.toMatchObject({ code: 'SIDECAR_REJECTED' });
  });

  it('reports a network failure as an unreachable sidecar', async () => {
    const client = createSidecarClient({
      channel: 'mercari',
      baseUrl: BASE,
      fetchImpl: () => {
        return Promise.reject(new TypeError('fetch failed http://sidecar.test Bearer abc.def'));
      },
    });
    const err = await client
      .createContext({ userDataDir: '/p', namespace: 'n' })
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'SIDECAR_UNAVAILABLE' });
    expect(String((err as Error).message)).not.toContain('abc.def');
  });
});

describe('withSidecarPage', () => {
  it('closes the context after success', async () => {
    const { fake, client } = make();
    const result = await withSidecarPage(client, { userDataDir: '/p', namespace: 'n' }, () =>
      Promise.resolve(42),
    );
    expect(result).toEqual({ value: 42, cleanupFailed: false });
    expect(fake.openContexts.size).toBe(0);
  });

  it('closes the context when the work throws, and rethrows', async () => {
    const { fake, client } = make();
    await expect(
      withSidecarPage(client, { userDataDir: '/p', namespace: 'n' }, () => {
        return Promise.reject(new Error('boom'));
      }),
    ).rejects.toThrow('boom');
    expect(fake.openContexts.size).toBe(0);
  });

  it('closes the context when page creation fails', async () => {
    const { fake, client } = make({
      failRoute: { match: 'POST /v1/contexts/ctx-1/pages', status: 500 },
    });
    await expect(
      withSidecarPage(client, { userDataDir: '/p', namespace: 'n' }, () => Promise.resolve(1)),
    ).rejects.toThrow(ConnectorPlatformError);
    expect(fake.openContexts.size).toBe(0);
  });

  it('flags a failed cleanup without hiding the result', async () => {
    const { client } = make({ failRoute: { match: 'DELETE /v1/contexts', status: 500 } });
    const result = await withSidecarPage(client, { userDataDir: '/p', namespace: 'n' }, () =>
      Promise.resolve('done'),
    );
    expect(result).toEqual({ value: 'done', cleanupFailed: true });
  });
});
