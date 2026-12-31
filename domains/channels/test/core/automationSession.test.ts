import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  decodeSession,
  encodeSession,
  hasVerifiedSession,
} from '../../src/core/automationSession.js';

describe('session payload', () => {
  it('round-trips a login and a verification time', () => {
    const raw = encodeSession({
      username: 'u',
      password: 'p',
      verifiedAt: '2026-12-20T00:00:00.000Z',
    });
    expect(decodeSession(raw)).toEqual({
      v: 1,
      username: 'u',
      password: 'p',
      verifiedAt: '2026-12-20T00:00:00.000Z',
    });
  });

  it('treats a login without verifiedAt as not verified', () => {
    const session = decodeSession(encodeSession({ username: 'u', password: 'p' }));
    expect(session).not.toBeNull();
    expect(hasVerifiedSession(session)).toBe(false);
  });

  it('treats a verified login as verified and null as not', () => {
    const session = decodeSession(
      encodeSession({ username: 'u', password: 'p', verifiedAt: '2026-12-20T00:00:00.000Z' }),
    );
    expect(hasVerifiedSession(session)).toBe(true);
    expect(hasVerifiedSession(null)).toBe(false);
  });

  it('returns null for anything that is not a session this code wrote', () => {
    for (const raw of [
      '',
      'not json',
      '{}',
      '{"v":2,"username":"u","password":"p"}',
      'ya29.oauth-token',
    ]) {
      expect(decodeSession(raw)).toBeNull();
    }
    expect(decodeSession('{"v":1,"username":"","password":"p"}')).toBeNull();
    expect(
      decodeSession('{"v":1,"username":"u","password":"p","verifiedAt":"yesterday"}'),
    ).toBeNull();
  });
});

it('round-trips any credentials and never throws on arbitrary input', async () => {
  await fc.assert(
    fc.property(fc.string({ minLength: 1 }), fc.string({ minLength: 1 }), (username, password) => {
      expect(decodeSession(encodeSession({ username, password }))).toEqual({
        v: 1,
        username,
        password,
      });
    }),
  );
  await fc.assert(
    fc.property(fc.string(), (raw) => {
      expect(() => decodeSession(raw)).not.toThrow();
    }),
  );
});
