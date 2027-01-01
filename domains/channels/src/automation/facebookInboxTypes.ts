/** Normalized buyer messages read from captured Facebook Marketplace inbox responses. */
export interface FacebookInboxMessage {
  externalMessageId: string;
  externalThreadId: string;
  externalListingId: string | null;
  buyerHandle: string;
  body: string;
  direction: 'inbound' | 'outbound';
  threadUrl: string | null;
}
