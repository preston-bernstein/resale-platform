import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Tier2ChannelControls } from './Tier2ChannelControls';
import type { ChannelSummary } from '@/shared/api/apiClient';
import { buildChannel } from '@/shared/testing/fixtures';
import { mockApi, sentBodies } from '@/shared/testing/mockApi';
import { renderWithQuery } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const bridge = { channel: 'poshmark', endpointUrl: 'http://h/hook', timeoutMs: 5000, isEnabled: true, updatedAt: 'x' };
const connection = {
  id: 'c',
  status: 'active',
  execution_mode: 'assisted',
  circuit_state: 'closed',
  consecutive_failures: 0,
  has_active_consent: true,
  last_error: null,
};

function poshmark(overrides: Partial<ChannelSummary> = {}) {
  return buildChannel('poshmark', { tier: 2, authMethod: 'assisted', ...overrides });
}

it('toggles automation consent from the current state', async () => {
  const spy = mockApi([['POST /api/channels/poshmark/consent', { enabled: false }]]);
  const onNotice = vi.fn();
  renderWithQuery(<Tier2ChannelControls channel={poshmark({ connection })} onNotice={onNotice} />);
  fireEvent.click(screen.getByRole('button', { name: 'Automation Consent Active' }));
  await vi.waitFor(() => expect(onNotice).toHaveBeenCalledWith('POSHMARK automation consent revoked.'));
  expect(sentBodies(spy, 'POST', '/api/channels/poshmark/consent')).toEqual([{ enabled: false }]);
});

it('offers opt-in when there is no consent yet', () => {
  renderWithQuery(<Tier2ChannelControls channel={poshmark()} onNotice={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Enable Opt-In Automation' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Ping Bridge' })).not.toBeInTheDocument();
});

it('requires an 8 character signing secret before saving a bridge', async () => {
  const spy = mockApi([['PUT /api/channels/poshmark/connector', { channel: 'poshmark', endpointUrl: 'http://e/h' }]]);
  renderWithQuery(<Tier2ChannelControls channel={poshmark()} onNotice={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Webhook Bridge' }));
  fireEvent.change(screen.getByPlaceholderText(/Connector Endpoint/), { target: { value: ' http://e/h ' } });
  fireEvent.change(screen.getByPlaceholderText(/HMAC/), { target: { value: 'short' } });
  expect(screen.getByRole('button', { name: 'Save Bridge' })).toBeDisabled();
  fireEvent.change(screen.getByPlaceholderText(/HMAC/), { target: { value: '12345678' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Bridge' }));
  await vi.waitFor(() => expect(sentBodies(spy, 'PUT', '/api/channels/poshmark/connector')).toHaveLength(1));
  expect(sentBodies(spy, 'PUT', '/api/channels/poshmark/connector')[0]).toEqual({
    endpointUrl: 'http://e/h',
    signingSecret: '12345678',
  });
});

it('pings and removes an existing bridge', async () => {
  mockApi([
    ['POST /api/channels/poshmark/connector/test', { ok: false, httpStatus: 500, latencyMs: 9, error: null }],
    ['DELETE /api/channels/poshmark/connector', { channel: 'poshmark', deleted: true }],
  ]);
  const onNotice = vi.fn();
  renderWithQuery(<Tier2ChannelControls channel={poshmark({ externalConnector: bridge })} onNotice={onNotice} />);
  expect(screen.getByText('Signed outbound bridge: http://h/hook')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ping Bridge' }));
  await vi.waitFor(() => expect(onNotice).toHaveBeenCalledWith('POSHMARK webhook connector failed: Unknown error'));
  fireEvent.click(screen.getByRole('button', { name: 'Remove POSHMARK webhook bridge' }));
  await vi.waitFor(() => expect(onNotice).toHaveBeenCalledWith('POSHMARK webhook connector removed.'));
});
