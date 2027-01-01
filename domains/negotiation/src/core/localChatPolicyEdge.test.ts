import { describe, expect, it } from 'vitest';
import { evaluateLocalChatMessage } from './localChatPolicy.js';

const base = {
  askCents: 10000,
  floorCents: 7500,
  autoAcceptCents: 9000,
  roundCount: 1,
};

describe('local chat policy edge cases', () => {
  it('uses explicit rationales for empty, risky and unknown messages', () => {
    expect(evaluateLocalChatMessage({ ...base, message: '   ' })).toEqual({
      action: 'manual_review',
      rationale: 'Empty buyer message.',
    });
    expect(evaluateLocalChatMessage({ ...base, message: 'call 555-123-4567' })).toEqual({
      action: 'manual_review',
      rationale: 'Message contains a link, phone number, email or off-platform payment request.',
    });
    expect(evaluateLocalChatMessage({ ...base, message: 'tell me more' })).toEqual({
      action: 'manual_review',
      rationale: 'No deterministic safe reply; needs operator review.',
    });
  });

  it('parses comma prices and zero offers without treating them as questions', () => {
    expect(
      evaluateLocalChatMessage({
        ...base,
        message: 'I can do $1,200',
        askCents: 200000,
        autoAcceptCents: 100000,
      }),
    ).toMatchObject({ action: 'accept', offerCents: 120000 });
    expect(evaluateLocalChatMessage({ ...base, message: 'I can do $0' })).toMatchObject({
      action: 'decline',
      offerCents: 0,
    });
  });

  it('disables auto-accept when no threshold is set and counter when floor equals ask', () => {
    expect(
      evaluateLocalChatMessage({
        ...base,
        message: 'Would you take $100?',
        autoAcceptCents: null,
        autoAcceptEnabled: false,
      }),
    ).toMatchObject({ action: 'manual_review' });
    expect(
      evaluateLocalChatMessage({
        ...base,
        message: 'Would you take $100?',
        askCents: 10000,
        floorCents: 10000,
        autoAcceptCents: null,
        autoAcceptEnabled: false,
      }),
    ).toMatchObject({ action: 'manual_review' });
  });

  it('escalates an invalid round count and reports offer rationales', () => {
    expect(
      evaluateLocalChatMessage({ ...base, message: 'Would you take $90?', roundCount: 0 }),
    ).toMatchObject({
      action: 'manual_review',
      rationale: expect.stringContaining('roundCount') as unknown,
    });
    expect(evaluateLocalChatMessage({ ...base, message: '$50 or $60' })).toMatchObject({
      action: 'manual_review',
      rationale: 'Buyer message has multiple price amounts.',
    });
    expect(evaluateLocalChatMessage({ ...base, message: 'Can you ship for $80?' })).toMatchObject({
      action: 'manual_review',
      rationale: 'Offer mentions shipping; local cash only.',
    });
    expect(evaluateLocalChatMessage({ ...base, message: '$50 cash' }).replyText).toContain(
      '$75.00',
    );
  });

  it('trims condition labels and truncates long replies', () => {
    const trimmed = evaluateLocalChatMessage({
      ...base,
      message: 'Any damage?',
      conditionLabel: '  Good  ',
    });
    expect(trimmed.replyText).toContain('Good.');
    const long = evaluateLocalChatMessage({
      ...base,
      message: 'Any damage?',
      conditionLabel: 'x'.repeat(400),
    });
    expect(long.replyText?.length).toBe(240);
    expect(long.rationale).toBe('Condition question answered from listing copy.');
  });
});
