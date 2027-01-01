import { z } from 'zod';
import { AUTOMATED_CHANNELS } from '#channels';

const automatedChannelSchema = z.enum(AUTOMATED_CHANNELS);
const MAX_PHOTOS = 24;
const params = z.object({ channel: automatedChannelSchema });

export const SAVE_AUTOMATION_LOGIN_SCHEMA = {
  operationId: 'saveChannelAutomationLogin',
  tags: ['Channels'],
  description:
    'Encrypts and stores the marketplace login used for sidecar automation. The password is never returned.',
  params,
  body: z.object({ username: z.string().trim().min(1), password: z.string().min(1) }),
};

export const RUN_AUTOMATION_LOGIN_SCHEMA = {
  operationId: 'runChannelAutomationLogin',
  tags: ['Channels'],
  description:
    'Signs in once through the stealth sidecar so its browser profile keeps the session. Needs automation consent. Under dry run it stops before the sign-in click.',
  params,
};

export const PROBE_AUTOMATION_SCHEMA = {
  operationId: 'probeChannelAutomation',
  tags: ['Channels'],
  description:
    "Opens the marketplace's public pages through the sidecar and reports the status code and whether a bot wall showed. No login, no consent needed, nothing is submitted.",
  params,
};

export const DRY_RUN_AUTOMATION_SCHEMA = {
  operationId: 'dryRunChannelAutomationListing',
  tags: ['Channels'],
  description:
    'Plans and runs a create-listing recipe through the sidecar without ever clicking the final submit, and returns what each step did. Needs automation consent.',
  params,
  body: z.object({
    itemId: z.uuid(),
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
    conditionLabel: z.string().trim().min(1),
    priceCents: z.number().int().positive(),
    photoKeys: z.array(z.string().trim().min(1)).max(MAX_PHOTOS).default([]),
  }),
};

export const SYNC_FACEBOOK_INBOX_SCHEMA = {
  operationId: 'syncFacebookInbox',
  tags: ['Channels'],
  description:
    'Reads the signed-in Facebook Marketplace inbox through the stealth sidecar, stores new buyer messages, and sends deterministic replies inside the item price limits. Needs automation consent.',
};
