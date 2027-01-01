import { describe, expect, it } from 'vitest';
import { evaluateLocalChatMessage } from './localChatPolicy.js';

const base = {
  askCents: 10000,
  floorCents: 7500,
  autoAcceptCents: 9000,
  roundCount: 1,
};

describe('local chat questions', () => {
  it('answers availability, pickup, condition, shipping and hold questions', () => {
    expect(
      evaluateLocalChatMessage({ ...base, message: 'Is this still available?' }),
    ).toMatchObject({
      action: 'reply',
      replyText: expect.stringContaining('still available') as unknown,
    });
    expect(evaluateLocalChatMessage({ ...base, message: 'Where can I pick up?' })).toMatchObject({
      action: 'reply',
      replyText: expect.stringContaining('public place') as unknown,
    });
    expect(
      evaluateLocalChatMessage({ ...base, message: 'Any damage?', conditionLabel: 'Good' }),
    ).toMatchObject({ action: 'reply', replyText: expect.stringContaining('Good') as unknown });
    expect(evaluateLocalChatMessage({ ...base, message: 'Can you ship it?' })).toMatchObject({
      action: 'reply',
      replyText: expect.stringContaining('local pickup only') as unknown,
    });
    expect(evaluateLocalChatMessage({ ...base, message: 'Can you hold it?' })).toMatchObject({
      action: 'reply',
      replyText: expect.stringContaining("can't hold") as unknown,
    });
  });

  it('escalates unknown messages and risky messages without replying', () => {
    expect(evaluateLocalChatMessage({ ...base, message: 'tell me more' }).action).toBe(
      'manual_review',
    );
    for (const message of [
      'text me at 555-123-4567',
      'can you do venmo?',
      'see https://example.com',
      'my email is a@b.com',
      'send google voice code',
    ]) {
      expect(evaluateLocalChatMessage({ ...base, message })).toMatchObject({
        action: 'manual_review',
      });
    }
  });
});

describe('local chat offers', () => {
  it('accepts an offer at or above auto-accept', () => {
    const out = evaluateLocalChatMessage({ ...base, message: 'Would you take $90?' });
    expect(out).toMatchObject({ action: 'accept', offerCents: 9000 });
    expect(out.replyText).toContain('$90.00');
  });

  it('counters once between floor and auto-accept, then escalates', () => {
    const out = evaluateLocalChatMessage({ ...base, message: 'I can do $80' });
    expect(out).toMatchObject({ action: 'counter', offerCents: 8000, counterCents: 8500 });
    expect(out.replyText).toContain('$85.00');
    expect(
      evaluateLocalChatMessage({ ...base, message: 'I can do $80', roundCount: 2 }).action,
    ).toBe('manual_review');
  });

  it('declines below floor and escalates ambiguous or shipping offers', () => {
    expect(evaluateLocalChatMessage({ ...base, message: '$50 cash' })).toMatchObject({
      action: 'decline',
      offerCents: 5000,
    });
    expect(evaluateLocalChatMessage({ ...base, message: '$50 or $60' }).action).toBe(
      'manual_review',
    );
    expect(evaluateLocalChatMessage({ ...base, message: 'Can you ship for $80?' }).action).toBe(
      'manual_review',
    );
    expect(evaluateLocalChatMessage({ ...base, message: '   ' }).action).toBe('manual_review');
  });
});
