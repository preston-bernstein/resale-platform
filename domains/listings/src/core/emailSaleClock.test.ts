import { expect, it } from 'vitest';
import { parseSaleNotificationEmail } from './emailSaleParser.js';

it('dates a sale email with no received time from the clock it is given', () => {
  const parsed = parseSaleNotificationEmail(
    { from: 'sales@poshmark.com', subject: 'You made a sale: Blue Jacket', text: 'item sold' },
    new Date('2030-02-03T04:05:06Z'),
  );
  expect(parsed?.saleDate).toBe('2030-02-03');
});
