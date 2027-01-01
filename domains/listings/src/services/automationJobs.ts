import type { DbClient } from '#generic/db.js';
import {
  applyAutomationMutationRow,
  applyAutomationPublishRow,
  deferAutomationJobRow,
  findAutomationListingContextRow,
  findChannelListingByExternalIdRow,
} from '../repo/automationJobRepo.js';
import type { SyncJobType } from '../types.js';

export type { AutomationListingContextRow } from '../repo/automationJobRepo.js';

export function loadAutomationListingContext(tx: DbClient, channelListingId: string) {
  return findAutomationListingContextRow(tx, channelListingId);
}

export function recordAutomationPublish(
  tx: DbClient,
  params: {
    channelListingId: string;
    externalListingId: string;
    externalUrl: string | null;
    priceCents: number;
    title: string;
  },
): Promise<void> {
  return applyAutomationPublishRow(tx, params);
}

const NEXT_STATUS: Readonly<Record<Exclude<SyncJobType, 'publish'>, string>> = {
  reconcile: 'active',
  pause: 'paused',
  resume: 'active',
  delist: 'delisted',
};

export function recordAutomationMutation(
  tx: DbClient,
  params: { channelListingId: string; jobType: Exclude<SyncJobType, 'publish'> },
): Promise<void> {
  return applyAutomationMutationRow(tx, {
    channelListingId: params.channelListingId,
    nextStatus: NEXT_STATUS[params.jobType],
  });
}

export function deferAutomationListing(
  tx: DbClient,
  params: { channelListingId: string; reason: string },
): Promise<void> {
  return deferAutomationJobRow(tx, params);
}

export function findChannelListingByExternalId(
  tx: DbClient,
  channel: string,
  externalListingId: string,
) {
  return findChannelListingByExternalIdRow(tx, channel, externalListingId);
}
