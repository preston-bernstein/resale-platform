import { expect, it } from 'vitest';
import { createOAuth2RefreshFn, exchangeOAuth2AuthorizationCode } from './oauth.js';

function stubTokenEndpoint() {
  const authHeaders: (string | null)[] = [];
  const bodies: string[] = [];
  const fetchImpl: typeof fetch = async (_url, init) => {
    const headers = new Headers(init?.headers);
    authHeaders.push(headers.get('authorization'));
    bodies.push(await new Response(init?.body ?? '').text());
    return new Response(
      JSON.stringify({
        access_token: 'new_access_1',
        token_type: 'bearer',
        refresh_token: 'new_refresh_1',
        expires_in: 1800,
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  };
  return { authHeaders, bodies, fetchImpl };
}

const CLIENT = {
  issuer: 'https://auth.example.com',
  tokenEndpoint: 'https://auth.example.com/token',
  clientId: 'cid',
};

it('executes an RFC 6749 refresh-token grant with HTTP Basic client auth', async () => {
  const stub = stubTokenEndpoint();
  const refresh = createOAuth2RefreshFn({
    ...CLIENT,
    clientSecret: 'csec',
    fetchImpl: stub.fetchImpl,
  });
  expect(await refresh('rt_1')).toEqual({
    accessToken: 'new_access_1',
    refreshToken: 'new_refresh_1',
    expiresInSeconds: 1800,
  });
  expect(stub.authHeaders[0]).toMatch(/^Basic /);
});

it('executes a refresh-token grant with the client secret in the POST body', async () => {
  const stub = stubTokenEndpoint();
  const refresh = createOAuth2RefreshFn({
    ...CLIENT,
    clientSecret: 'csec',
    authMethod: 'post',
    fetchImpl: stub.fetchImpl,
  });
  await refresh('rt_2');
  expect(stub.bodies[0]).toContain('client_secret=csec');
});

it('executes a refresh-token grant for a public client with no client auth', async () => {
  const stub = stubTokenEndpoint();
  const refresh = createOAuth2RefreshFn({
    ...CLIENT,
    authMethod: 'none',
    fetchImpl: stub.fetchImpl,
  });
  await refresh('rt_3');
  expect(stub.authHeaders[0]).toBeNull();
});

it('uses the provider error_description when an authorization-code exchange is rejected', async () => {
  const fetchImpl: typeof fetch = () =>
    Promise.resolve(
      new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'code expired' }), {
        status: 400,
      }),
    );

  await expect(
    exchangeOAuth2AuthorizationCode({
      tokenEndpoint: 'https://example.test/token',
      clientId: 'client',
      redirectUri: 'https://example.test/callback',
      code: 'code',
      codeVerifier: 'verifier',
      authMethod: 'none',
      fetchImpl,
    }),
  ).rejects.toThrow('OAuth token exchange failed: code expired');
});
