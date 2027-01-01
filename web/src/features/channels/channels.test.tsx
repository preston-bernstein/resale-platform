import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildChannel } from '@/shared/testing/fixtures';
import { mockApi } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const reverb = buildChannel('reverb', {
  displayName: 'Reverb',
  bindingMode: 'binding_payment_pending',
  hasCredentials: true,
  connection: {
    id: 'conn-rev',
    status: 'active',
    execution_mode: 'api',
    circuit_state: 'closed',
    consecutive_failures: 0,
    has_active_consent: false,
    last_error: null,
  },
});
const ebay = buildChannel('ebay', {
  displayName: 'eBay',
  bindingMode: 'binding_payment_pending',
  authMethod: 'oauth2_pkce',
  hasAppCredentials: true,
});

const tier1Routes = [
  ['/api/channels/reverb/pat', { connectionId: 'conn-rev', channel: 'reverb', authScheme: 'pat' }],
  [
    '/api/channels/reverb/test',
    { ok: true, channel: 'reverb', environment: 'production', httpStatus: 200, accountLabel: 'Preston Gear', error: null, latencyMs: 42 },
  ],
  [
    '/api/channels/ebay/oauth/start',
    { channel: 'ebay', authorizeUrl: 'https://auth.ebay.com/oauth2/authorize?state=st-1', state: 'st-1' },
  ],
  ['/api/channels/ebay/oauth/complete', { connectionId: 'conn-eb', channel: 'ebay', status: 'active' }],
  ['/api/channels', { channels: [reverb, ebay] }],
] as const;

function expectPosted(spy: ReturnType<typeof mockApi>, url: string, method: string) {
  return waitFor(() => {
    expect(spy).toHaveBeenCalledWith(url, expect.objectContaining({ method }));
  });
}

it('ChannelsPage connects Reverb via PAT, runs Test Connection, and configures + completes eBay BYO OAuth', async () => {
  vi.spyOn(window, 'open').mockImplementation(() => null);
  const fetchSpy = mockApi(tier1Routes);

  renderApp('/channels');
  expect(await screen.findByText('Reverb')).toBeInTheDocument();

  fireEvent.change(screen.getByPlaceholderText(/Personal Access Token/i), {
    target: { value: 'rev-tok-123' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Save Token/i }));
  await expectPosted(fetchSpy, '/api/channels/reverb/pat', 'POST');

  fireEvent.click(screen.getByRole('button', { name: /Test Connection/i }));
  expect(await screen.findByText(/Preston Gear \(42ms\)/i)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Connect OAuth/i }));
  const pasteInput = await screen.findByPlaceholderText(/Paste redirected callback URL/i);
  fireEvent.change(pasteInput, {
    target: { value: 'https://resale.local/api/channels/ebay/oauth/callback?code=c1&state=st-1' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Complete OAuth/i }));
  await expectPosted(fetchSpy, '/api/channels/ebay/oauth/complete', 'POST');
});

const poshmark = buildChannel('poshmark', {
  displayName: 'Poshmark',
  tier: 2,
  defaultMode: 'assisted',
  authMethod: 'assisted',
  externalConnector: null,
});

const tier2Routes = [
  ['/api/listings/email-sale-ingest', { status: 'sold_and_fanned_out' }],
  ['/api/channels/poshmark/connector', { channel: 'poshmark', endpointUrl: 'http://127.0.0.1:9000/hook' }],
  ['/api/channels', { channels: [poshmark] }],
] as const;

function fillSaleEmail() {
  fireEvent.click(screen.getByRole('button', { name: /Ingest Sale Email/i }));
  fireEvent.change(screen.getByPlaceholderText(/orders@poshmark.com/i), {
    target: { value: 'orders@poshmark.com' },
  });
  fireEvent.change(screen.getByPlaceholderText(/Your item sold/i), {
    target: { value: 'Congrats! Your item sold' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Process Sale Email/i }));
}

it('ChannelsPage renders CSV export links, ingests a sale email, and configures a Tier-2 webhook bridge', async () => {
  const fetchSpy = mockApi(tier2Routes);

  renderApp('/channels');
  expect(await screen.findByText('Poshmark')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Poshmark Bulk CSV/i })).toHaveAttribute(
    'href',
    '/api/listings/export.csv?format=poshmark&status=all',
  );

  fillSaleEmail();
  expect(await screen.findByText(/sold_and_fanned_out/i)).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Webhook Bridge/i }));
  fireEvent.change(screen.getByPlaceholderText(/Connector Endpoint URL/i), {
    target: { value: 'http://127.0.0.1:9000/hook' },
  });
  fireEvent.change(screen.getByPlaceholderText(/HMAC-SHA256 Signing Secret/i), {
    target: { value: 'whsec_123456789' },
  });
  fireEvent.click(screen.getByRole('button', { name: /Save Bridge/i }));
  await expectPosted(fetchSpy, '/api/channels/poshmark/connector', 'PUT');
});
