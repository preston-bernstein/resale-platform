import type { DbClient } from '#generic/db.js';
import { type AlertSink, trySendAlert } from '#generic/ntfy.js';
import type { ChannelId } from '#product/coreTypes.js';
import { insertSaleConflict } from '../repo/listingRepo.js';

const MAX_NTFY_ACTION_BUTTONS = 3;

function notifyDoubleSaleConflict(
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
    body: `Already sold on ${params.existingPlatform ?? 'unknown'}, but a conflicting sale arrived from ${params.conflictingChannel} (ref: ${params.externalOrderRef}). Resolve immediately!`,
    priority: 'urgent',
    tags: ['rotating_light', 'warning'],
  });
}

export interface SaleConflictOutcome {
  outcome: 'conflict_double_sale';
  apiDelistQueued: number;
  assistedDelistTasks: number;
  alertDeliveryError?: string;
}

export interface SaleConflictRecordInput {
  itemId: string;
  itemTitle: string;
  existingPlatform: ChannelId | null;
  conflictingChannel: ChannelId;
  externalOrderRef: string;
  details: Record<string, unknown>;
}

export function buildSaleConflictRecord(
  itemTitle: string,
  existingPlatform: ChannelId | null,
  input: {
    itemId: string;
    winningChannel: ChannelId;
    salePriceCents: number;
    saleDate: string;
    externalOrderRef: string;
  },
  extra?: Record<string, unknown>,
): SaleConflictRecordInput {
  return {
    itemId: input.itemId,
    itemTitle,
    existingPlatform,
    conflictingChannel: input.winningChannel,
    externalOrderRef: input.externalOrderRef,
    details: { salePriceCents: input.salePriceCents, saleDate: input.saleDate, ...extra },
  };
}

export async function recordSaleConflictOutcome(
  tx: DbClient,
  params: SaleConflictRecordInput,
  alertSink: AlertSink,
): Promise<SaleConflictOutcome> {
  await insertSaleConflict(tx, {
    itemId: params.itemId,
    winningChannel: params.existingPlatform ?? 'other',
    conflictingChannel: params.conflictingChannel,
    conflictingOrderRef: params.externalOrderRef,
    details: params.details,
  });
  const alertDeliveryError = await notifyDoubleSaleConflict(alertSink, {
    itemTitle: params.itemTitle,
    existingPlatform: params.existingPlatform,
    conflictingChannel: params.conflictingChannel,
    externalOrderRef: params.externalOrderRef,
  });
  return {
    outcome: 'conflict_double_sale',
    apiDelistQueued: 0,
    assistedDelistTasks: 0,
    ...(alertDeliveryError ? { alertDeliveryError } : {}),
  };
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
