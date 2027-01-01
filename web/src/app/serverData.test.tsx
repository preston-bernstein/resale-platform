import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildChannel } from '@/shared/testing/fixtures';
import { mockApi } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const connection = {
  id: 'conn-rev',
  environment: 'production',
  status: 'active',
  execution_mode: 'api',
  circuit_state: 'closed',
  consecutive_failures: 0,
  has_active_consent: false,
  last_error: null,
};

it('keeps the environment picker on the value the server holds after a refetch', async () => {
  const reverb = buildChannel('reverb', { displayName: 'Reverb', hasCredentials: true, connection });
  const reply = { channels: [reverb] };
  mockApi([
    ['/api/channels/reverb/pat', { connectionId: 'conn-rev', channel: 'reverb', authScheme: 'pat' }],
    ['/api/channels', reply],
  ]);
  renderApp('/channels');
  const picker = await screen.findByLabelText('Reverb environment');
  expect(picker).toHaveValue('production');
  reply.channels = [{ ...reverb, connection: { ...connection, environment: 'sandbox' } }];
  fireEvent.change(screen.getByPlaceholderText(/Personal Access Token/i), { target: { value: 't' } });
  fireEvent.click(screen.getByRole('button', { name: /Save Token/i }));
  await waitFor(() => expect(picker).toHaveValue('sandbox'));
});

it('opens the bridge form with the endpoint the server holds after a refetch', async () => {
  const connector = {
    channel: 'poshmark',
    endpointUrl: 'http://old.test/hook',
    timeoutMs: 15000,
    isEnabled: true,
    updatedAt: '2026-12-01 00:00:00+00',
  };
  const poshmark = buildChannel('poshmark', {
    tier: 2,
    authMethod: 'assisted',
    externalConnector: connector,
  });
  const reply = { channels: [poshmark] };
  mockApi([
    [
      '/api/channels/poshmark/consent',
      { connectionId: 'c', channel: 'poshmark', enabled: true },
    ],
    ['/api/channels', reply],
  ]);
  renderApp('/channels');
  await screen.findByText(/old\.test/);
  const updated = { ...connector, endpointUrl: 'http://new.test/hook' };
  reply.channels = [{ ...poshmark, externalConnector: updated }];
  fireEvent.click(screen.getByRole('button', { name: /Enable Opt-In Automation/i }));
  await screen.findByText(/new\.test/);
  fireEvent.click(screen.getByRole('button', { name: /Edit Webhook Bridge/i }));
  expect(screen.getByPlaceholderText(/Connector Endpoint URL/i)).toHaveValue('http://new.test/hook');
});

it('reports an API response that does not match the contract instead of rendering it', async () => {
  mockApi([['/api/offers', { offers: [{ thread: { id: 7 }, decisionCard: null }] }]]);
  renderApp('/offers');
  expect(await screen.findByText(/unexpected response from \/api\/offers/i)).toBeInTheDocument();
});
