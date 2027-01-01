/** Unverified selectors for the Facebook Marketplace inbox, shared by read and reply flows. */
export const FACEBOOK_INBOX_CONFIG = {
  landingUrl: 'https://www.facebook.com/marketplace/',
  captureUrlPattern: '/api/graphql',
  inboxClickSelectors: [
    'a[href*="/marketplace/inbox"]',
    '[aria-label="Inbox"]',
    'div[role="button"]:has-text("Inbox")',
  ],
  messageInputSelectors: [
    'div[role="textbox"][contenteditable="true"]',
    'textarea[aria-label*="message" i]',
  ],
  sendSelectors: ['[aria-label="Send"]', 'div[role="button"]:has-text("Send")'],
  settleMs: 3000,
} as const;
