import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Tier1ChannelControls } from './Tier1ChannelControls';
import { buildChannel } from '@/shared/testing/fixtures';
import { apiError, mockApi, sentBodies } from '@/shared/testing/mockApi';
import { renderWithQuery } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function typeInto(placeholder: RegExp | string, value: string) {
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
}

it('saves a Discogs token with the optional trimmed user agent', async () => {
  const spy = mockApi([['POST /api/channels/discogs/pat', { connectionId: 'c', channel: 'discogs', authScheme: 'pat' }]]);
  const onNotice = vi.fn();
  renderWithQuery(<Tier1ChannelControls channel={buildChannel('discogs')} onNotice={onNotice} />);
  expect(screen.queryByLabelText('DISCOGS environment')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save Token' })).toBeDisabled();
  typeInto(/Paste DISCOGS/, 'tok');
  typeInto(/Optional User-Agent/, ' UA/1 ');
  fireEvent.click(screen.getByRole('button', { name: 'Save Token' }));
  await vi.waitFor(() => expect(onNotice).toHaveBeenCalledWith('DISCOGS Personal Access Token encrypted and saved.'));
  expect(sentBodies(spy, 'POST', '/api/channels/discogs/pat')).toEqual([
    { token: 'tok', environment: 'production', userAgent: 'UA/1' },
  ]);
});

it('reports a token error through onNotice', async () => {
  mockApi([['POST /api/channels/reverb/pat', apiError('bad token', 401)]]);
  const onNotice = vi.fn();
  renderWithQuery(<Tier1ChannelControls channel={buildChannel('reverb')} onNotice={onNotice} />);
  typeInto(/Paste REVERB/, 'tok');
  fireEvent.click(screen.getByRole('button', { name: 'Save Token' }));
  await vi.waitFor(() => expect(onNotice).toHaveBeenCalledWith('REVERB token error: bad token'));
});

it('sends the chosen environment', async () => {
  const spy = mockApi([['POST /api/channels/reverb/pat', { connectionId: 'c', channel: 'reverb', authScheme: 'pat' }]]);
  renderWithQuery(<Tier1ChannelControls channel={buildChannel('reverb')} onNotice={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('REVERB environment'), { target: { value: 'sandbox' } });
  typeInto(/Paste REVERB/, 'tok');
  fireEvent.click(screen.getByRole('button', { name: 'Save Token' }));
  await vi.waitFor(() => expect(sentBodies(spy, 'POST', '/api/channels/reverb/pat')).toHaveLength(1));
  expect(sentBodies(spy, 'POST', '/api/channels/reverb/pat')[0]).toMatchObject({ environment: 'sandbox' });
});

it('saves eBay app credentials with the secret and RuName', async () => {
  const spy = mockApi([['PUT /api/channels/ebay/app-credentials', { channel: 'ebay', configured: true }]]);
  const channel = buildChannel('ebay', { authMethod: 'oauth2_pkce' });
  const onNotice = vi.fn();
  renderWithQuery(<Tier1ChannelControls channel={channel} onNotice={onNotice} />);
  expect(screen.getByRole('button', { name: 'Connect OAuth' })).toBeInTheDocument();
  typeInto(/Client ID \(App ID\)/, 'cid');
  typeInto(/Client Secret/, ' sec ');
  typeInto(/RuName/, ' ru ');
  fireEvent.click(screen.getByRole('button', { name: 'Save App Credentials' }));
  await vi.waitFor(() => expect(onNotice).toHaveBeenCalledWith('EBAY BYO app credentials encrypted and saved.'));
  expect(sentBodies(spy, 'PUT', '/api/channels/ebay/app-credentials')).toEqual([
    { environment: 'production', clientId: 'cid', clientSecret: 'sec', ruName: 'ru' },
  ]);
});

it('asks for the Etsy shop id and keystring only', () => {
  const channel = buildChannel('etsy', { authMethod: 'oauth2_pkce', hasAppCredentials: true, hasCredentials: true });
  renderWithQuery(<Tier1ChannelControls channel={channel} onNotice={vi.fn()} />);
  expect(screen.queryByPlaceholderText(/Client ID/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Update App Credentials' }));
  expect(screen.getByPlaceholderText(/Etsy API Keystring/)).toBeInTheDocument();
  expect(screen.getByPlaceholderText(/Etsy Shop ID/)).toBeInTheDocument();
  expect(screen.queryByPlaceholderText(/Client Secret/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reconnect OAuth' })).toBeInTheDocument();
});

it('shows a failed connection test with its error', async () => {
  mockApi([
    ['POST /api/channels/reverb/test', { ok: false, channel: 'reverb', environment: 'production', httpStatus: 401, accountLabel: null, latencyMs: 5, error: 'denied' }],
  ]);
  const onNotice = vi.fn();
  renderWithQuery(<Tier1ChannelControls channel={buildChannel('reverb', { hasCredentials: true })} onNotice={onNotice} />);
  fireEvent.click(screen.getByRole('button', { name: /Test Connection/ }));
  expect(await screen.findByText('denied')).toBeInTheDocument();
  expect(onNotice).toHaveBeenCalledWith('REVERB test failed: denied');
});
