import type { DbClient } from '#generic/db.js';
import { type AlertSink, type NtfyAction, trySendAlert } from '#generic/ntfy.js';
import type { AlertLinkBuilder } from '#product/actionTokens.js';
import type { ChannelId } from '#product/coreTypes.js';
import { insertSaleConflict } from '../repo/listingRepo.js';

const MAX_NTFY_ACTION_BUTTONS = 3;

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
  alertLinks?: AlertLinkBuilder,
): Promise<SaleConflictOutcome> {
  const conflictId = await insertSaleConflict(tx, {
    itemId: params.itemId,
    winningChannel: params.existingPlatform ?? 'other',
    conflictingChannel: params.conflictingChannel,
    conflictingOrderRef: params.externalOrderRef,
    details: params.details,
  });
  const alertDeliveryError = await notifyDoubleSaleConflict(alertSink, {
    conflictId,
    itemTitle: params.itemTitle,
    existingPlatform: params.existingPlatform,
    conflictingChannel: params.conflictingChannel,
    externalOrderRef: params.externalOrderRef,
    alertLinks,
  });
  return {
    outcome: 'conflict_double_sale',
    apiDelistQueued: 0,
    assistedDelistTasks: 0,
    ...(alertDeliveryError ? { alertDeliveryError } : {}),
  };
}

export interface AssistedDelistTarget {
  taskId: string;
  channel: string;
  url: string | null;
}

function buildAssistedDelistActions(
  targets: readonly AssistedDelistTarget[],
  alertLinks?: AlertLinkBuilder,
): NtfyAction[] {
  const firstTask = targets[0];
  const btnLabel =
    targets.length === 1 && firstTask
      ? `Mark ${firstTask.channel} Delisted`
      : 'Mark First Delisted';
  const quickActionBtn = firstTask
    ? alertLinks?.completeTaskAction?.(firstTask.taskId, btnLabel)
    : undefined;
  const maxViewButtons = quickActionBtn ? MAX_NTFY_ACTION_BUTTONS - 1 : MAX_NTFY_ACTION_BUTTONS;
  const actions: NtfyAction[] = targets
    .filter((u): u is AssistedDelistTarget & { url: string } => Boolean(u.url))
    .slice(0, maxViewButtons)
    .map((u) => ({ action: 'view', label: `Delist ${u.channel}`, url: u.url }));
  if (quickActionBtn) actions.push(quickActionBtn);
  return actions;
}

export function notifyAssistedDelists(
  alertSink: AlertSink,
  params: {
    itemTitle: string;
    winningChannel: ChannelId;
    assistedTargets: readonly AssistedDelistTarget[];
    alertLinks?: AlertLinkBuilder | undefined;
  },
): Promise<string | undefined> {
  const { itemTitle, winningChannel, assistedTargets, alertLinks } = params;
  if (assistedTargets.length === 0) return Promise.resolve(undefined);
  const channelList = assistedTargets.map((u) => u.channel).join(', ');
  const firstTask = assistedTargets[0];
  const clickUrl = firstTask ? alertLinks?.taskUrl?.(firstTask.taskId) : undefined;
  const actions = buildAssistedDelistActions(assistedTargets, alertLinks);
  return trySendAlert(alertSink, {
    title: `SOLD on ${winningChannel}: Delist ${itemTitle}`,
    body: `Immediately delist from: ${channelList}\n${assistedTargets
      .map((u) => `- ${u.channel}: ${u.url ?? '(open app)'}`)
      .join('\n')}`,
    priority: 'urgent',
    tags: ['rotating_light'],
    ...(clickUrl ? { clickUrl } : {}),
    ...(actions.length > 0 ? { actions } : {}),
  });
}

function notifyDoubleSaleConflict(
  alertSink: AlertSink,
  params: {
    conflictId: string;
    itemTitle: string;
    existingPlatform: ChannelId | null;
    conflictingChannel: ChannelId;
    externalOrderRef: string;
    alertLinks?: AlertLinkBuilder | undefined;
  },
): Promise<string | undefined> {
  const conflictUrl = params.alertLinks?.conflictUrl?.(params.conflictId);
  return trySendAlert(alertSink, {
    title: `CRITICAL DOUBLE-SALE CONFLICT: ${params.itemTitle}`,
    body: `Already sold on ${params.existingPlatform ?? 'unknown'}, but a conflicting sale arrived from ${params.conflictingChannel} (ref: ${params.externalOrderRef}). Resolve immediately!`,
    priority: 'urgent',
    tags: ['rotating_light', 'warning'],
    ...(conflictUrl
      ? {
          clickUrl: conflictUrl,
          actions: [{ action: 'view', label: 'Resolve Conflict', url: conflictUrl }],
        }
      : {}),
  });
}
