import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { parseSaleNotificationEmail } from './emailSaleParser.js';

it('never throws and returns a safe price and date for any sale email', async () => {
  await fc.assert(
    fc.property(fc.string(), fc.string(), fc.string(), (subject, text, receivedAt) => {
      const parsed = parseSaleNotificationEmail(
        {
          from: 'sales@poshmark.com',
          subject: `You made a sale ${subject}`,
          text,
          receivedAt,
        },
        new Date(),
      );
      expect(parsed?.channel).toBe('poshmark');
      expect(parsed?.saleDate).toHaveLength(10);
      const cents = parsed?.salePriceCents;
      expect(cents === null || (Number.isSafeInteger(cents) && Number(cents) >= 0)).toBe(true);
    }),
  );
});

it('rejects a look-alike sender domain', async () => {
  await fc.assert(
    fc.property(fc.stringMatching(/^[a-z]{1,12}$/), (prefix) => {
      expect(
        parseSaleNotificationEmail(
          {
            from: `x@${prefix}poshmark.com`,
            subject: 'You made a sale',
            text: 'item sold',
          },
          new Date(),
        ),
      ).toBeNull();
    }),
  );
});
