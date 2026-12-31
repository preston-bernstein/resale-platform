import { describe, expect, it } from 'vitest';
import { parseSaleNotificationEmail } from './emailSaleParser.js';

const NOW = new Date('2030-02-03T04:05:06Z');

const parse = (subject: string, text: string, from = 'sales@poshmark.com', receivedAt?: string) =>
  parseSaleNotificationEmail({ from, subject, text, receivedAt }, NOW);

describe('sale email fields', () => {
  it.each([
    ['You made a sale "Blue Jacket"', 'x', 'Blue Jacket'],
    ['You made a sale', 'see “Red Hat” now', 'Red Hat'],
    ['You made a sale', 'Item:   Green Scarf  \nbye', 'Green Scarf'],
    ['You made a sale', 'listing : Old Lamp', 'Old Lamp'],
    ['Sold on Mercari:  Tape Deck ', 'item sold', 'Tape Deck'],
    ['  Your item sold  ', 'thanks', 'Your item sold'],
  ])('takes the title from "%s" / "%s"', (subject, text, title) => {
    expect(parse(subject, text)?.itemTitleHint).toBe(title);
  });

  it.each([
    ['You made a sale', 'for $1,234.50 today', 123_450],
    ['You made a sale $ 12', 'x', 1200],
    ['You made a sale $9', 'paid $7.5', 750],
    ['You made a sale', 'no price', null],
  ])('takes the price from "%s" / "%s"', (subject, text, cents) => {
    expect(parse(subject, text)?.salePriceCents).toBe(cents);
  });

  it.each([
    ['Order #AB-123', 'AB-123'],
    ['order number: 9999', '9999'],
    ['Transaction: T_1_2', 'T_1_2'],
    ['order id 45678', '45678'],
    ['nothing here', null],
  ])('takes the order reference from "%s"', (text, ref) => {
    expect(parse('You made a sale', text)?.externalOrderRef).toBe(ref);
  });

  it.each([
    ['2026-12-02T14:00:00Z', '2026-12-02'],
    ['not a date', '2030-02-03'],
    ['', '2030-02-03'],
  ])('dates a mail received at "%s"', (receivedAt, saleDate) => {
    expect(parse('You made a sale', 'x', 'a@mercari.com', receivedAt)?.saleDate).toBe(saleDate);
  });
});

describe('sale email sender', () => {
  it.each([
    ['Shop <no-reply@mail.Poshmark.com>', 'poshmark'],
    ['a@depop.com.', 'depop'],
    ['a@vinted.co.uk', 'vinted'],
    ['a@facebookmail.com', 'fb_marketplace'],
    ['a@reverb.com', 'reverb'],
  ])('maps %s', (from, channel) => {
    expect(parse('You made a sale', 'x', from)?.channel).toBe(channel);
  });

  it.each(['no address', 'a@example.com', ''])('ignores the sender "%s"', (from) => {
    expect(parse('You made a sale', 'x', from)).toBeNull();
  });

  it('ignores a message with no sale signal or no title', () => {
    expect(parse('Weekly news', 'hello')).toBeNull();
    expect(parse('', 'item sold')).toBeNull();
  });
});
