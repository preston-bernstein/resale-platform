import { expect, it } from 'vitest';
import { ValidationError } from '#generic/errors.js';
import {
  assertOAuthChannel,
  assertPatChannel,
  getChannelAuthMethod,
  isTier1Channel,
  parseOAuthCallbackInput,
  resolveOAuthEndpointUrl,
} from '../../src/core/tier1AuthConfig.js';

it('names the auth method of each channel', () => {
  expect(isTier1Channel('ebay')).toBe(true);
  expect(isTier1Channel('poshmark')).toBe(false);
  expect(getChannelAuthMethod('reverb')).toBe('pat');
  expect(getChannelAuthMethod('etsy')).toBe('oauth2_pkce');
  expect(getChannelAuthMethod('poshmark')).toBe('assisted');
});

it('lets only OAuth channels start OAuth and only PAT channels take a token', () => {
  expect(['ebay', 'etsy'].map((c) => assertOAuthChannel(c as 'ebay'))).toEqual(['ebay', 'etsy']);
  expect(['reverb', 'discogs'].map((c) => assertPatChannel(c as 'reverb'))).toEqual([
    'reverb',
    'discogs',
  ]);
  expect(() => assertOAuthChannel('reverb')).toThrow('Channel reverb does not use BYO OAuth2 PKCE');
  expect(() => assertPatChannel('ebay')).toThrow(
    'Channel ebay does not accept Personal Access Tokens',
  );
});

it('picks the endpoint of the environment, then production, then nothing', () => {
  const map = { production: 'p', sandbox: 's' };
  expect(resolveOAuthEndpointUrl(map, 'sandbox')).toBe('s');
  expect(resolveOAuthEndpointUrl(map, 'draft_only')).toBe('p');
  expect(resolveOAuthEndpointUrl({}, 'sandbox')).toBe('');
});

it('reads code and state from the callback URL, and prefers explicit values', () => {
  const callbackUrl = '  https://x.test/cb?code=%20c1%20&state=s1  ';
  expect(parseOAuthCallbackInput({ callbackUrl })).toEqual({ code: 'c1', state: 's1' });
  expect(parseOAuthCallbackInput({ callbackUrl, code: ' c2 ', state: ' s2 ' })).toEqual({
    code: 'c2',
    state: 's2',
  });
  expect(parseOAuthCallbackInput({ code: 'c3', state: 's3' })).toEqual({ code: 'c3', state: 's3' });
});

it.each([
  [{ code: 'c' }, 'OAuth completion requires both code and state parameters'],
  [{ state: 's' }, 'OAuth completion requires both code and state parameters'],
  [
    { callbackUrl: 'https://x.test/cb' },
    'OAuth completion requires both code and state parameters',
  ],
  [{ callbackUrl: 'nope' }, 'callbackUrl must be a valid URL containing code and state'],
  [{ callbackUrl: 'https://x.test/cb?error=denied' }, 'Marketplace OAuth error: denied'],
  [
    { callbackUrl: 'https://x.test/cb?error=denied&error_description=no' },
    'Marketplace OAuth error: denied (no)',
  ],
])('rejects %o', (input, message) => {
  expect(() => parseOAuthCallbackInput(input)).toThrow(new ValidationError(message));
});
