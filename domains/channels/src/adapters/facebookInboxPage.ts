import { ConnectorPlatformError } from '../core/errors.js';
import type { FacebookInboxMessage } from '../core/facebookInbox.js';
import { parseFacebookInboxResponses } from '../core/facebookInbox.js';
import { FACEBOOK_INBOX_CONFIG } from '../core/facebookInboxConfig.js';
import type { SidecarClient } from './sidecarContract.js';

const CHANNEL = 'fb_marketplace' as const;

async function tryClick(client: SidecarClient, pageId: string, selectors: readonly string[]) {
  for (const selector of selectors) {
    try {
      await client.click(pageId, selector);
      return true;
    } catch {
      // WHY: selectors differ by account rollout; try the next inbox control.
    }
  }
  return false;
}

async function tryFill(
  client: SidecarClient,
  pageId: string,
  selectors: readonly string[],
  value: string,
): Promise<boolean> {
  for (const selector of selectors) {
    try {
      await client.fill(pageId, selector, value);
      return true;
    } catch {
      // WHY: the composer DOM changes often, so try each known textbox selector.
    }
  }
  return false;
}

export async function readInboxMessages(
  client: SidecarClient,
  pageId: string,
  sleep: (ms: number) => Promise<void>,
): Promise<{ messages: FacebookInboxMessage[]; captured: number }> {
  await client.startNetworkCapture(pageId, { urlPattern: FACEBOOK_INBOX_CONFIG.captureUrlPattern });
  try {
    await client.navigate(pageId, FACEBOOK_INBOX_CONFIG.landingUrl);
    await tryClick(client, pageId, FACEBOOK_INBOX_CONFIG.inboxClickSelectors);
    await sleep(FACEBOOK_INBOX_CONFIG.settleMs);
    const capture = await client.networkCapture(pageId);
    return {
      messages: parseFacebookInboxResponses(capture.responses),
      captured: capture.responses.length,
    };
  } finally {
    await client.stopNetworkCapture(pageId).catch(() => undefined);
  }
}

export async function sendInboxReply(
  client: SidecarClient,
  pageId: string,
  threadUrl: string,
  text: string,
): Promise<void> {
  await client.navigate(pageId, threadUrl);
  const filled = await tryFill(client, pageId, FACEBOOK_INBOX_CONFIG.messageInputSelectors, text);
  if (!filled) {
    throw new ConnectorPlatformError(CHANNEL, 'INBOX_COMPOSER_MISSING', 'no message box found');
  }
  const clicked = await tryClick(client, pageId, FACEBOOK_INBOX_CONFIG.sendSelectors);
  if (!clicked) {
    throw new ConnectorPlatformError(CHANNEL, 'INBOX_SEND_MISSING', 'no send button found');
  }
}
