import type { DbClient } from '#generic/db.js';
import { formatUsd } from '#generic/money/money.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import { isNullish } from '#generic/nullish.js';
import type { AlertLinkBuilder } from '#product/actionTokens.js';
import type { ChannelId } from '#product/coreTypes.js';
import { listOpenItemThreads } from '../repo/threadRepo.js';

export function notifyOfferAwaitingReview(
  alertSink: AlertSink | undefined,
  params: {
    threadId: string;
    itemTitle: string;
    channel: ChannelId;
    buyerOfferCents: number;
    estimatedNetCents: number;
  },
  alertLinks?: AlertLinkBuilder,
): Promise<string | undefined> {
  const offerUrl = alertLinks?.offerUrl?.(params.threadId);
  return trySendAlert(alertSink, {
    title: `Offer on ${params.channel}: ${formatUsd(params.buyerOfferCents)} (${params.itemTitle})`,
    body: `Estimated net payout after fees: ${formatUsd(params.estimatedNetCents)}. Tap to review decision card.`,
    priority: 'high',
    tags: ['envelope'],
    ...(offerUrl
      ? {
          clickUrl: offerUrl,
          actions: [{ action: 'view', label: 'Review Offer Card', url: offerUrl }],
        }
      : {}),
  });
}

export async function countAndNotifyCompetingChannels(
  tx: DbClient,
  itemId: string,
  alertSink?: AlertSink,
  alertLinks?: AlertLinkBuilder,
): Promise<number> {
  const open = await listOpenItemThreads(tx, itemId);
  const distinct = new Set(open.map((r) => r.channel)).size;
  if (distinct >= 2) {
    const compareUrl = alertLinks?.itemOffersUrl?.(itemId);
    const body = open
      .map(
        (r) =>
          `- ${r.channel}: ${!isNullish(r.latest_buyer_offer_cents) ? formatUsd(r.latest_buyer_offer_cents) : 'N/A'}`,
      )
      .join('\n');
    await trySendAlert(alertSink, {
      title: `Competing offers on ${distinct} channels!`,
      body,
      priority: 'high',
      tags: ['moneybag'],
      ...(compareUrl
        ? {
            clickUrl: compareUrl,
            actions: [{ action: 'view', label: 'Compare Offers', url: compareUrl }],
          }
        : {}),
    });
  }
  return distinct;
}
