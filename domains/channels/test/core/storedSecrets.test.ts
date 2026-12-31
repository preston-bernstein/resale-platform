import { describe, expect, it } from 'vitest';
import { oauthTokenSchema, tier1AppConfigSchema } from '../../src/core/storedSecrets.js';

const TOKEN = { accessToken: 'a', refreshToken: 'r', expiresInSeconds: 1, scopes: ['s'] };
const APP = {
  clientId: 'c',
  clientSecret: 's',
  ruName: 'r',
  shopId: '1',
  scopes: 'x y',
  userAgent: 'u/1',
};

describe('stored secret shapes', () => {
  it('reads every token field and needs only the access token', () => {
    expect(oauthTokenSchema.parse(TOKEN)).toEqual(TOKEN);
    expect(oauthTokenSchema.parse({ accessToken: 'a' })).toEqual({ accessToken: 'a' });
  });

  it.each([
    {},
    { accessToken: 1 },
    { ...TOKEN, refreshToken: 1 },
    { ...TOKEN, expiresInSeconds: '1' },
    { ...TOKEN, scopes: [1] },
  ])('refuses the token %o', (value) => {
    expect(oauthTokenSchema.safeParse(value).success).toBe(false);
  });

  it('reads every app credential field and needs only the client id', () => {
    expect(tier1AppConfigSchema.parse(APP)).toEqual(APP);
    expect(tier1AppConfigSchema.parse({ clientId: 'c' })).toEqual({ clientId: 'c' });
  });

  it.each(['clientId', 'clientSecret', 'ruName', 'shopId', 'scopes', 'userAgent'])(
    'refuses a %s that is not text',
    (field) => {
      expect(tier1AppConfigSchema.safeParse({ ...APP, [field]: 1 }).success).toBe(false);
    },
  );
});
