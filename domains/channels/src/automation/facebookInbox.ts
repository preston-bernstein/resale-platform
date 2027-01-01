export type { FacebookInboxMessage } from './facebookInboxTypes.js';

import type { FacebookInboxMessage } from './facebookInboxTypes.js';

/** Keep only the newest inbound message per thread, so already-answered chats are skipped. */
export function actionableInboundMessages(
  messages: readonly FacebookInboxMessage[],
): FacebookInboxMessage[] {
  const latest = new Map<string, FacebookInboxMessage>();
  for (const message of messages) latest.set(message.externalThreadId, message);
  return [...latest.values()].filter((message) => message.direction === 'inbound');
}
export { parseFacebookInboxResponses } from './facebookInboxParser.js';
