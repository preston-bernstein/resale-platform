import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';

function renderChannels() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/channels']}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ChannelsPage — Tier-1 PAT, BYO OAuth & Live Test Connection UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('connects Reverb via PAT, runs Test Connection, and configures + completes eBay BYO OAuth', async () => {
    vi.spyOn(window, 'open').mockImplementation(() => null);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/channels')) {
        return new Response(
          JSON.stringify({
            channels: [
              {
                id: 'reverb',
                displayName: 'Reverb',
                tier: 1,
                defaultMode: 'api',
                bindingMode: 'binding_payment_pending',
                authMethod: 'pat',
                hasAppCredentials: false,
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
              },
              {
                id: 'ebay',
                displayName: 'eBay',
                tier: 1,
                defaultMode: 'api',
                bindingMode: 'binding_payment_pending',
                authMethod: 'oauth2_pkce',
                hasAppCredentials: true,
                hasCredentials: false,
                connection: null,
              },
            ],
          }),
        );
      }
      if (url.includes('/api/channels/reverb/pat')) {
        return new Response(
          JSON.stringify({ connectionId: 'conn-rev', channel: 'reverb', authScheme: 'pat' }),
        );
      }
      if (url.includes('/api/channels/reverb/test')) {
        return new Response(
          JSON.stringify({
            ok: true,
            channel: 'reverb',
            httpStatus: 200,
            accountLabel: 'Preston Gear',
            latencyMs: 42,
          }),
        );
      }
      if (url.includes('/api/channels/ebay/oauth/start')) {
        return new Response(
          JSON.stringify({
            channel: 'ebay',
            authorizeUrl: 'https://auth.ebay.com/oauth2/authorize?state=st-1',
            state: 'st-1',
          }),
        );
      }
      if (url.includes('/api/channels/ebay/oauth/complete')) {
        return new Response(JSON.stringify({ connectionId: 'conn-eb', channel: 'ebay', status: 'active' }));
      }
      return new Response(JSON.stringify({}));
    });

    renderChannels();
    expect(await screen.findByText('Reverb')).toBeInTheDocument();

    // Save Reverb PAT
    fireEvent.change(screen.getByPlaceholderText(/Personal Access Token/i), {
      target: { value: 'rev-tok-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Token/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/channels/reverb/pat',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    // Test Reverb Connection
    fireEvent.click(screen.getByRole('button', { name: /Test Connection/i }));
    expect(await screen.findByText(/Preston Gear \(42ms\)/i)).toBeInTheDocument();

    // Start eBay OAuth and finish via Paste Redirect URL fallback
    fireEvent.click(screen.getByRole('button', { name: /Connect OAuth/i }));
    const pasteInput = await screen.findByPlaceholderText(/Paste redirected callback URL/i);
    fireEvent.change(pasteInput, {
      target: { value: 'https://resale.local/api/channels/ebay/oauth/callback?code=c1&state=st-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Complete OAuth/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/channels/ebay/oauth/complete',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });
});
