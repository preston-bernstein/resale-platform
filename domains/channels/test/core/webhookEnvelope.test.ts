import { describe, expect, it } from 'vitest';
import {
  isTimestampWithinReplayWindow,
  MAX_WEBHOOK_BODY_BYTES,
  parseInboundWebhookPayload,
  SUPPORTED_WEBHOOK_CHANNELS,
  validateWebhookRequestEnvelope,
} from '../../src/core/webhookPayload.js';

const NOW = 1_900_000_000;
const NOW_ISO = new Date(NOW * 1000).toISOString();

const parse = (body: unknown) => parseInboundWebhookPayload(Buffer.from(JSON.stringify(body)), NOW);

const envelope = (overrides: {
  size?: number;
  signatureHeader?: string | undefined;
  timestampHeader?: string;
}) => {
  const { size = 2, ...rest } = overrides;
  return validateWebhookRequestEnvelope({
    rawBody: Buffer.alloc(size),
    signatureHeader: 'sig',
    nowSeconds: NOW,
    ...rest,
  });
};

describe('webhook request envelope', () => {
  it.each([0, MAX_WEBHOOK_BODY_BYTES + 1])('refuses a body of %i bytes', (size) => {
    expect(envelope({ size })).toEqual({ httpStatus: 400, reason: 'Invalid webhook payload size' });
  });

  it('accepts a body at the size limit and a timestamp in the window', () => {
    expect(envelope({ size: MAX_WEBHOOK_BODY_BYTES })).toBeNull();
    expect(envelope({ timestampHeader: String(NOW - 300) })).toBeNull();
  });

  it.each([undefined, '', '  '])('refuses the signature header %o', (signatureHeader) => {
    expect(envelope({ signatureHeader })).toEqual({
      httpStatus: 401,
      reason: 'Missing signature header',
    });
  });

  it.each(['', ' ', 'abc', String(NOW + 301)])('refuses the timestamp "%s"', (timestampHeader) => {
    expect(envelope({ timestampHeader })).toEqual({
      httpStatus: 400,
      reason: 'Timestamp outside ±5 minute replay window',
    });
  });

  it('rejects a timestamp that is not a finite number', () => {
    expect(isTimestampWithinReplayWindow(Number.NaN, NOW)).toBe(false);
    expect(isTimestampWithinReplayWindow(Number.POSITIVE_INFINITY, NOW)).toBe(false);
  });

  it('supports the three webhook channels', () => {
    expect([...SUPPORTED_WEBHOOK_CHANNELS]).toEqual(['ebay', 'reverb', 'etsy']);
  });
});

describe('webhook payload', () => {
  it.each([
    {},
    { timestamp: NOW },
    { notification: { publishDate: NOW_ISO, extra: 1 }, metadata: { topic: 't', extra: 1 } },
  ])('accepts %o and keeps unknown fields', (body) => {
    expect(parse(body)).toEqual({ ok: true, body });
  });

  it('reports malformed JSON', () => {
    expect(parseInboundWebhookPayload(Buffer.from('{'), NOW)).toEqual({
      ok: false,
      reason: 'Malformed JSON body',
    });
  });

  it.each([
    [],
    { event_id: '  ' },
    { topic: '' },
    { event_type: ' ' },
    { notification: { notificationId: ' ' } },
    { notification: { publishDate: '' } },
    { metadata: { topic: ' ' } },
    { timestamp: '1' },
  ])('refuses the structure %o', (body) => {
    expect(parse(body)).toEqual({ ok: false, reason: 'Invalid webhook payload structure' });
  });

  it('refuses a stale eBay publish date and a stale payload timestamp', () => {
    expect(parse({ notification: { publishDate: '2000-01-01T00:00:00Z' } })).toEqual({
      ok: false,
      reason: 'eBay publishDate outside ±5 minute replay window',
    });
    expect(parse({ timestamp: 0 })).toEqual({
      ok: false,
      reason: 'Payload timestamp outside ±5 minute replay window',
    });
  });
});
