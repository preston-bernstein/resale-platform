import { describe, expect, it } from 'vitest';
import { createOAuth2RefreshFn } from './oauth.js';

describe('shared/generic/oauth', () => {
  it('executes RFC 6749 refresh-token grants across basic, post, and none auth methods', async () => {
    const authHeaders: Array<string | null> = [];
    const bodies: string[] = [];
    const stubFetch: typeof fetch = async (_url, init) => {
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

    const basicRefresh = createOAuth2RefreshFn({
      issuer: 'https://auth.example.com',
      tokenEndpoint: 'https://auth.example.com/token',
      clientId: 'cid',
      clientSecret: 'csec',
      fetchImpl: stubFetch,
    });
    expect(await basicRefresh('rt_1')).toEqual({
      accessToken: 'new_access_1',
      refreshToken: 'new_refresh_1',
      expiresInSeconds: 1800,
    });
    expect(authHeaders[0]).toMatch(/^Basic /);

    const postRefresh = createOAuth2RefreshFn({
      issuer: 'https://auth.example.com',
      tokenEndpoint: 'https://auth.example.com/token',
      clientId: 'cid',
      clientSecret: 'csec',
      authMethod: 'post',
      fetchImpl: stubFetch,
    });
    await postRefresh('rt_2');
    expect(bodies[1]).toContain('client_secret=csec');

    const publicRefresh = createOAuth2RefreshFn({
      issuer: 'https://auth.example.com',
      tokenEndpoint: 'https://auth.example.com/token',
      clientId: 'cid',
      authMethod: 'none',
      fetchImpl: stubFetch,
    });
    await publicRefresh('rt_3');
    expect(authHeaders[2]).toBeNull();
  });
});
