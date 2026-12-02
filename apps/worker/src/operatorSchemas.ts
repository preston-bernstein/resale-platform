import { z } from 'zod';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import type { ChannelId } from '#product/coreTypes.js';

export const MAX_OPERATOR_BODY_BYTES = 65_536;
export const PUBLIC_OPERATOR_PATHS: ReadonlySet<string> = new Set([
  '/healthz',
  '/readyz',
  '/metrics',
  '/openapi.json',
  '/api/actions',
]);

const MAX_BUYER_LABEL_LEN = 200;
const MAX_HOLD_MINUTES = 10_080;
const MAX_ACTION_TOKEN_LEN = 1024;

export const tenantUuidSchema = z.string().uuid();

const localPickupBodySchema = z.object({
  itemId: z.string().uuid(),
  channel: z
    .string()
    .refine((c): c is ChannelId => Object.hasOwn(CHANNEL_CATALOG, c), 'Unknown channel'),
  agreedPriceCents: z.number().int().nonnegative(),
  buyerLabel: z.string().min(1).max(MAX_BUYER_LABEL_LEN),
  holdMinutes: z.number().int().positive().max(MAX_HOLD_MINUTES).optional(),
});

const releaseParamsSchema = z.object({
  reservationId: z.string().uuid(),
});

const signedActionBodySchema = z.object({
  token: z.string().min(1).max(MAX_ACTION_TOKEN_LEN),
});

export const LOCAL_PICKUP_ROUTE_SCHEMA = {
  operationId: 'startLocalPickupReservation',
  tags: ['Reservations'],
  description:
    'Atomically acquires a 1-of-1 local pickup reservation and moves the item from Listed to Sale Pending.',
  body: localPickupBodySchema,
};

export const RELEASE_RESERVATION_ROUTE_SCHEMA = {
  operationId: 'releaseLocalPickupReservation',
  tags: ['Reservations'],
  description:
    'Releases an active local pickup reservation and reverts the item from Sale Pending back to Listed.',
  params: releaseParamsSchema,
};

export const SIGNED_ACTION_ROUTE_SCHEMA = {
  operationId: 'executeSignedQuickAction',
  tags: ['Actions'],
  description:
    'Executes a short-lived, replay-protected HMAC-SHA256 signed quick-action triggered from an ntfy 1-tap notification button.',
  body: signedActionBodySchema,
};

export const NOTIFICATION_TEST_ROUTE_SCHEMA = {
  operationId: 'sendTestNotification',
  tags: ['Notifications'],
  description:
    'Publishes a test push notification to the configured external ntfy server to verify end-to-end delivery.',
};

export const OPERATOR_OPENAPI_META = {
  openApiTitle: 'Resale Platform — operator-api',
  openApiDescription:
    'Private LAN/Tailscale Operator Action API protected by Authentik forward-auth and optional shared proxy secret.',
  openApiContact: { name: 'Resale Platform Maintainers' },
  openApiTags: [
    {
      name: 'Dashboard',
      description: 'Unified operator action queue counts across domains',
    },
    {
      name: 'Inventory',
      description: 'Mobile item intake, EXIF-stripped photos, bin locations, and catalog lookup',
    },
    {
      name: 'Listings',
      description: 'Cross-listing, Tier-2 Copy Kits, manual tasks, and double-sale conflicts',
    },
    {
      name: 'Negotiation',
      description: 'Offer inbox, Assisted Decision Cards, and OCC-protected offer responses',
    },
    {
      name: 'Reservations',
      description: 'Atomic 1-of-1 local pickup and payment hold reservations',
    },
    {
      name: 'Channels',
      description: 'Marketplace connections, circuit breakers, OAuth PKCE, and automation consent',
    },
    {
      name: 'Actions',
      description: 'Cryptographically signed 1-tap ntfy quick-actions',
    },
    {
      name: 'Notifications',
      description: 'External ntfy push notification verification and management',
    },
  ],
};
