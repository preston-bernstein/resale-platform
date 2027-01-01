// A rethrown error keeps the original as its cause (typescript pack, ts-error-handling).

import { expect, it } from 'vitest';
import { z } from 'zod';
import { errorOf } from '#test/resultError.js';
import { createChannelHttpClient } from '../../src/adapters/httpClient.js';
import { createSidecarClient } from '../../src/automation/sidecarClient.js';
import { parseOAuthCallbackInput } from '../../src/core/tier1AuthConfig.js';

const CAUSED = { cause: expect.any(Error) as Error };

it('keeps the parse error behind a malformed marketplace reply', async () => {
  const client = createChannelHttpClient({
    channel: 'reverb',
    baseUrl: 'https://example.test',
    buildAuthHeaders: () => ({}),
    fetchImpl: () => Promise.resolve(new Response('not json', { status: 200 })),
  });
  await expect(client.json('token', 'x', z.object({}), { method: 'GET' })).rejects.toMatchObject(
    CAUSED,
  );
});

it('keeps the network error behind an unreachable sidecar', async () => {
  const sidecar = createSidecarClient({
    channel: 'poshmark',
    baseUrl: 'https://example.test',
    fetchImpl: () => {
      return Promise.reject(new TypeError('connect refused'));
    },
  });
  await expect(sidecar.content('page')).rejects.toMatchObject(CAUSED);
});

it('keeps the URL error behind an unreadable OAuth callback', () => {
  expect(errorOf(parseOAuthCallbackInput({ callbackUrl: 'not a url' }))).toEqual(
    expect.objectContaining(CAUSED),
  );
});
