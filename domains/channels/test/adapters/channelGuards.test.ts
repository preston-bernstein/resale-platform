import { expect, it } from 'vitest';
import type { DbClient } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import { errorOf } from '#test/resultError.js';
import { buildAadScope } from '../../src/core/rateLimits.js';
import {
  validateWebhookRequestEnvelope,
  verifyEbayEcdsaSignature,
  verifyHmacSha256Signature,
} from '../../src/core/webhookVerify.js';
import { assertActionCooldown, assertSlidingWindowCap } from '../../src/services/pacing.js';

it('guards webhook envelope edges, signature verification and AAD scope', async () => {
  expect(
    validateWebhookRequestEnvelope({
      nowSeconds: Math.floor(Date.now() / 1000),
      rawBody: Buffer.from('{}'),
      signatureHeader: '   ',
    })?.httpStatus,
  ).toBe(401);
  expect(
    validateWebhookRequestEnvelope({
      nowSeconds: Math.floor(Date.now() / 1000),
      rawBody: Buffer.from('{}'),
      signatureHeader: 'sig',
      timestampHeader: '   ',
    })?.httpStatus,
  ).toBe(400);
  expect(verifyHmacSha256Signature(Buffer.from('{}'), 'deadbeef', '')).toBe(false);
  expect(await verifyEbayEcdsaSignature(Buffer.from('{}'), '   ', () => Promise.resolve(''))).toBe(
    false,
  );
  expect(errorOf(buildAadScope('  ', 'conn-1'))).toBeInstanceOf(ValidationError);
});

it('rejects invalid pacing cooldowns and sliding-window caps', async () => {
  const noopTx: DbClient = {
    query() {
      return Promise.resolve({ rows: [], rowCount: 0 });
    },
  };
  await expect(
    assertActionCooldown(noopTx, {
      channel: 'poshmark',
      connectionId: 'c1',
      actionKind: 'poshmark_delist',
      cooldownDays: 0,
    }),
  ).rejects.toThrow(ValidationError);
  await expect(
    assertSlidingWindowCap(noopTx, {
      channel: 'poshmark',
      connectionId: 'c1',
      actionKind: 'poshmark_share',
      windowHours: 24,
      cap: 0,
    }),
  ).rejects.toThrow(ValidationError);
});
