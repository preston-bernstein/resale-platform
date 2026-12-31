import type { paths } from './openapiTypes';

/** Compile-time contract assertion binding this client to docs/openapi/operator-api.json. */
export type OperatorApiPaths = paths;

export interface DashboardCounts {
  openManualTasks: number;
  urgentDelistTasks: number;
  openConflicts: number;
  pendingSyncJobs: number;
  openOffers: number;
  activeReservations: number;
  expiredReservations: number;
  degradedChannels: number;
}

export interface InventoryItem {
  id: string;
  internal_sku: string | null;
  category: 'book' | 'clothing' | 'electronics' | 'music_media' | 'music_gear' | 'general';
  title: string;
  description: string | null;
  status: string;
  location_id: string | null;
  acquisition_cost_cents: number;
  listing_price_cents: number | null;
  floor_price_cents: number | null;
  auto_accept_price_cents: number | null;
  primary_photo_id?: string | null;
  updated_at: string;
}

export interface ItemPhoto {
  id: string;
  item_id: string;
  mime_type: string;
  size_bytes: number | null;
  alt_tag: string | null;
}

export interface LocationEntry {
  id: string;
  code: string;
  label: string;
}

export interface ManualTask {
  id: string;
  item_id: string;
  item_title: string;
  channel: string;
  external_url: string | null;
  task_type: string;
  urgency: 'urgent' | 'normal' | 'low';
  status: string;
  payload_snapshot: Record<string, unknown>;
  submitted_external_url: string | null;
  created_at: string;
}

export interface SaleConflict {
  id: string;
  item_id: string;
  item_title: string;
  winning_channel: string;
  conflicting_channel: string;
  conflicting_order_ref: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface AssistedDecisionCard {
  channel: string;
  bindingMode: string;
  nonBindingWarning: boolean;
  offerGrossCents: number;
  channelFeeCents: number;
  estimatedNetCents: number;
  estimatedProfitCents: number;
  recommendedAction: 'ACCEPT' | 'COUNTER' | 'DECLINE' | 'REVIEW';
  suggestedCounterCents?: number;
  rationale: string;
  cannedLocalReply?: string;
}

export interface OfferWithCard {
  thread: {
    id: string;
    item_id: string;
    item_title: string;
    channel: string;
    buyer_handle: string;
    status: string;
    latest_buyer_offer_cents: number | null;
    latest_seller_counter_cents: number | null;
    version: number;
  };
  decisionCard: AssistedDecisionCard | null;
}

export interface ReservationEntry {
  id: string;
  item_id: string;
  item_title: string;
  channel: string;
  kind: string;
  status: string;
  agreed_price_cents: number;
  buyer_label: string | null;
  expires_at: string;
}

export interface ExternalConnectorSummary {
  channel: string;
  endpointUrl: string;
  timeoutMs: number;
  isEnabled: boolean;
  updatedAt: string;
}

export interface ChannelSummary {
  id: string;
  displayName: string;
  tier: number;
  defaultMode: string;
  bindingMode: string;
  authMethod: 'pat' | 'oauth2_pkce' | 'assisted';
  hasAppCredentials: boolean;
  hasCredentials: boolean;
  externalConnector?: ExternalConnectorSummary | null;
  connection: {
    id: string;
    environment?: string;
    status: string;
    execution_mode: string;
    external_account_id?: string | null;
    circuit_state: string;
    consecutive_failures: number;
    has_active_consent: boolean;
    has_credentials?: boolean;
    last_error: string | null;
  } | null;
}

export interface ChannelTestResult {
  ok: boolean;
  channel: string;
  environment: string;
  httpStatus: number | null;
  accountLabel: string | null;
  error: string | null;
  latencyMs: number;
}

export function formatCents(cents: number | null | undefined): string {
  if (cents == null) return '—';
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function parseUsdToCents(raw: string): number | undefined {
  const cleaned = raw.replace(/[^0-9.]/g, '').trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : undefined;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { message?: string; error?: string };
      msg = err.message ?? err.error ?? msg;
    } catch {
      // WHY: the error body may not be JSON, so the status text stays as the message.
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const api = {
  getDashboard: () => apiRequest<DashboardCounts>('/api/dashboard'),
  listItems: (search?: string) =>
    apiRequest<{ items: InventoryItem[] }>(
      `/api/items${search ? `?search=${encodeURIComponent(search)}` : ''}`,
    ),
  getItem: (id: string) =>
    apiRequest<{ item: InventoryItem; photos: ItemPhoto[] }>(`/api/items/${encodeURIComponent(id)}`),
  createItem: (body: Record<string, unknown>) =>
    apiRequest<{ item: InventoryItem }>('/api/items', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  uploadPhoto: (itemId: string, dataBase64: string, altTag?: string) =>
    apiRequest<{ photo: ItemPhoto }>(`/api/items/${encodeURIComponent(itemId)}/photos`, {
      method: 'POST',
      body: JSON.stringify({ dataBase64, altTag }),
    }),
  listLocations: () => apiRequest<{ locations: LocationEntry[] }>('/api/locations'),
  lookupCatalog: (params: { isbn?: string; discogsReleaseId?: string }) => {
    const q = params.isbn
      ? `isbn=${encodeURIComponent(params.isbn)}`
      : `discogsReleaseId=${encodeURIComponent(params.discogsReleaseId ?? '')}`;
    return apiRequest<{ kind: string; result: Record<string, unknown> | null }>(
      `/api/catalog/lookup?${q}`,
    );
  },
  crossListItem: (itemId: string, channels: string[]) =>
    apiRequest<{ queuedApiJobs: number; createdManualTasks: string[] }>(
      `/api/items/${encodeURIComponent(itemId)}/cross-list`,
      { method: 'POST', body: JSON.stringify({ channels }) },
    ),
  markItemSold: (
    itemId: string,
    body: { winningChannel: string; salePriceCents: number; saleDate: string; externalOrderRef: string },
  ) =>
    apiRequest<{ outcome: string }>(`/api/items/${encodeURIComponent(itemId)}/mark-sold`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listTasks: (status: 'open' | 'completed' | 'all' = 'open') =>
    apiRequest<{ tasks: ManualTask[] }>(`/api/tasks?status=${status}`),
  completeTask: (taskId: string, submittedExternalUrl?: string) =>
    apiRequest<{ reconciled: boolean }>(`/api/tasks/${encodeURIComponent(taskId)}/complete`, {
      method: 'POST',
      body: JSON.stringify(submittedExternalUrl ? { submittedExternalUrl } : {}),
    }),
  listConflicts: () => apiRequest<{ conflicts: SaleConflict[] }>('/api/conflicts?onlyOpen=true'),
  resolveConflict: (conflictId: string, resolutionNote: string) =>
    apiRequest<{ resolved: boolean }>(`/api/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolutionNote }),
    }),
  listOffers: () => apiRequest<{ offers: OfferWithCard[] }>('/api/offers?onlyActive=true'),
  respondOffer: (
    threadId: string,
    body: {
      expectedVersion: number;
      decision: 'accept' | 'counter' | 'decline';
      counterCents?: number;
      rationale?: string;
    },
  ) =>
    apiRequest<{ threadId: string; decision: string; reservationId?: string }>(
      `/api/offers/${encodeURIComponent(threadId)}/respond`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  listReservations: () =>
    apiRequest<{ reservations: ReservationEntry[] }>('/api/reservations?onlyActive=true'),
  startLocalPickup: (body: {
    itemId: string;
    channel: string;
    agreedPriceCents: number;
    buyerLabel: string;
    holdMinutes?: number;
  }) =>
    apiRequest<{ reservationId: string }>('/api/reservations/local-pickup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  releaseReservation: (reservationId: string) =>
    apiRequest<{ released: boolean }>(
      `/api/reservations/${encodeURIComponent(reservationId)}/release`,
      { method: 'POST' },
    ),
  listChannels: () => apiRequest<{ channels: ChannelSummary[] }>('/api/channels'),
  setChannelConsent: (channel: string, enabled: boolean) =>
    apiRequest<{ enabled: boolean }>(`/api/channels/${encodeURIComponent(channel)}/consent`, {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),
  connectChannelPat: (
    channel: string,
    body: { token: string; environment?: string; userAgent?: string },
  ) =>
    apiRequest<{ connectionId: string; channel: string; authScheme: 'pat' }>(
      `/api/channels/${encodeURIComponent(channel)}/pat`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  saveChannelAppCredentials: (
    channel: string,
    body: {
      environment?: string;
      clientId: string;
      clientSecret?: string;
      ruName?: string;
      shopId?: string;
    },
  ) =>
    apiRequest<{ channel: string; configured: true }>(
      `/api/channels/${encodeURIComponent(channel)}/app-credentials`,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  startChannelOAuth: (channel: string, body: { environment?: string } = {}) =>
    apiRequest<{ authorizeUrl: string; state: string }>(
      `/api/channels/${encodeURIComponent(channel)}/oauth/start`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  completeChannelOAuth: (
    channel: string,
    body: { code?: string; state?: string; callbackUrl?: string },
  ) =>
    apiRequest<{ connectionId: string; channel: string; status: string }>(
      `/api/channels/${encodeURIComponent(channel)}/oauth/complete`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  testChannelConnection: (channel: string, body: { environment?: string } = {}) =>
    apiRequest<ChannelTestResult>(`/api/channels/${encodeURIComponent(channel)}/test`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  saveExternalConnector: (
    channel: string,
    body: { endpointUrl: string; signingSecret: string; timeoutMs?: number },
  ) =>
    apiRequest<{ channel: string; endpointUrl: string }>(
      `/api/channels/${encodeURIComponent(channel)}/connector`,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  deleteExternalConnector: (channel: string) =>
    apiRequest<{ channel: string; deleted: boolean }>(
      `/api/channels/${encodeURIComponent(channel)}/connector`,
      { method: 'DELETE' },
    ),
  testExternalConnector: (channel: string) =>
    apiRequest<{ ok: boolean; httpStatus: number | null; latencyMs: number; error: string | null }>(
      `/api/channels/${encodeURIComponent(channel)}/connector/test`,
      { method: 'POST' },
    ),
  ingestSaleEmail: (body: { messageId: string; from: string; subject: string; text: string }) =>
    apiRequest<{ status: string; matchedItemId?: string }>('/api/listings/email-sale-ingest', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getCsvExportUrl: (format: 'generic' | 'poshmark' | 'fb_commerce', status = 'all') =>
    `/api/listings/export.csv?format=${encodeURIComponent(format)}&status=${encodeURIComponent(status)}`,
  sendTestNotification: () =>
    apiRequest<{ sent: boolean; topic: string }>('/api/notifications/test', { method: 'POST' }),
};
