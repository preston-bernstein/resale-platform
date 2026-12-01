import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import type { ChannelId } from '#product/coreTypes.js';

const MAX_NTFY_ACTION_BUTTONS = 3;

export function notifyDoubleSaleConflict(
  alertSink: AlertSink,
  params: {
    itemTitle: string;
    existingPlatform: ChannelId | null;
    conflictingChannel: ChannelId;
    externalOrderRef: string;
  },
): Promise<string | undefined> {
  return trySendAlert(alertSink, {
    title: `CRITICAL DOUBLE-SALE CONFLICT: ${params.itemTitle}`,
    body: `Already sold on ${params.existingPlatform}, but a conflicting sale arrived from ${params.conflictingChannel} (ref: ${params.externalOrderRef}). Resolve immediately!`,
    priority: 'urgent',
    tags: ['rotating_light', 'warning'],
  });
}

export function notifyAssistedDelists(
  alertSink: AlertSink,
  itemTitle: string,
  winningChannel: ChannelId,
  assistedUrls: ReadonlyArray<{ channel: string; url: string | null }>,
): Promise<string | undefined> {
  if (assistedUrls.length === 0) return Promise.resolve(undefined);
  const channelList = assistedUrls.map((u) => u.channel).join(', ');
  return trySendAlert(alertSink, {
    title: `SOLD on ${winningChannel}: Delist ${itemTitle}`,
    body: `Immediately delist from: ${channelList}\n${assistedUrls
      .map((u) => `- ${u.channel}: ${u.url ?? '(open app)'}`)
      .join('\n')}`,
    priority: 'urgent',
    tags: ['rotating_light'],
    actions: assistedUrls
      .filter((u): u is { channel: string; url: string } => Boolean(u.url))
      .slice(0, MAX_NTFY_ACTION_BUTTONS)
      .map((u) => ({ action: 'view' as const, label: `Delist ${u.channel}`, url: u.url })),
  });
}
