import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import {
  isTimestampWithinReplayWindow,
  parseInboundWebhookPayload,
  REPLAY_TOLERANCE_SECONDS,
} from '../../src/core/webhookPayload.js';

it('accepts a timestamp exactly when it is within the tolerance', async () => {
  await fc.assert(
    fc.property(fc.integer(), fc.integer(), (timestamp, now) => {
      expect(isTimestampWithinReplayWindow(timestamp, now)).toBe(
        Math.abs(now - timestamp) <= REPLAY_TOLERANCE_SECONDS,
      );
    }),
  );
});

it('never throws on arbitrary request bytes', async () => {
  await fc.assert(
    fc.property(fc.uint8Array(), (bytes) => {
      expect(typeof parseInboundWebhookPayload(Buffer.from(bytes), 0).ok).toBe('boolean');
    }),
  );
});
