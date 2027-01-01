import { describe, expect, it } from 'vitest';
import {
  actionableInboundMessages,
  parseFacebookInboxResponses,
} from '../../src/automation/facebookInbox.js';

const payload = {
  data: {
    threads: {
      edges: [
        {
          node: {
            thread_id: 't-1',
            marketplace_listing_id: '123456',
            buyer_name: 'Sam Buyer',
            thread_url: '/messages/t/t-1/',
            messages: {
              edges: [
                {
                  node: {
                    message_id: 'm-1',
                    body: 'Is this still available?',
                    is_sent_by_viewer: false,
                  },
                },
                {
                  node: {
                    message_id: 'm-2',
                    body: 'Yes, it is.',
                    is_sent_by_viewer: true,
                  },
                },
              ],
            },
          },
        },
        {
          node: {
            thread_id: 't-2',
            marketplace_listing_id: '999',
            buyer_name: 'Pat',
            messages: {
              edges: [
                {
                  node: {
                    message_id: 'm-3',
                    body: 'Would you take $40?',
                    sender: { name: 'Pat' },
                    __typename: 'Message',
                  },
                },
              ],
            },
          },
        },
      ],
    },
  },
};

describe('parseFacebookInboxResponses', () => {
  it('reads thread context, direction, listing and thread URL', () => {
    const messages = parseFacebookInboxResponses([{ body: `for (;;);${JSON.stringify(payload)}` }]);
    expect(messages).toHaveLength(3);
    expect(messages[0]).toMatchObject({
      externalMessageId: 'm-1',
      externalThreadId: 't-1',
      externalListingId: '123456',
      buyerHandle: 'Sam Buyer',
      direction: 'inbound',
      threadUrl: 'https://www.facebook.com/messages/t/t-1/',
    });
    expect(messages[1]).toMatchObject({ direction: 'outbound', body: 'Yes, it is.' });
    expect(messages[2]).toMatchObject({
      externalListingId: '999',
      buyerHandle: 'Pat',
      direction: 'inbound',
    });
  });

  it('reads listing ids from marketplace links and skips non-JSON bodies', () => {
    const messages = parseFacebookInboxResponses([
      { body: 'not json' },
      {
        body: JSON.stringify({
          item: {
            thread_id: 't-3',
            url: 'https://www.facebook.com/marketplace/item/777/',
            message_id: 'm-4',
            body: 'Hello',
          },
        }),
      },
    ]);
    expect(messages[0]).toMatchObject({
      externalListingId: '777',
      externalThreadId: 't-3',
      body: 'Hello',
    });
  });

  it('keeps only the newest inbound message per thread', () => {
    const messages = parseFacebookInboxResponses([{ body: JSON.stringify(payload) }]);
    expect(actionableInboundMessages(messages).map((m) => m.externalMessageId)).toEqual(['m-3']);
  });
});
