import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from './App';

function renderAt(initialPath: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Companion Operator PWA', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Action Queue counts, urgent banners, and triggers Test ntfy push', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/dashboard')) {
        return new Response(
          JSON.stringify({
            openManualTasks: 2,
            urgentDelistTasks: 1,
            openConflicts: 1,
            pendingSyncJobs: 0,
            openOffers: 1,
            activeReservations: 0,
            expiredReservations: 0,
            degradedChannels: 0,
          }),
        );
      }
      if (url.includes('/api/tasks')) {
        return new Response(
          JSON.stringify({
            tasks: [
              {
                id: 'task-1',
                item_id: 'item-1',
                item_title: 'Moog Sub 37',
                channel: 'fb_marketplace',
                external_url: null,
                task_type: 'delist',
                urgency: 'urgent',
                status: 'open',
                payload_snapshot: {},
                submitted_external_url: null,
                created_at: '2026-12-01T00:00:00Z',
              },
            ],
          }),
        );
      }
      if (url.includes('/api/offers')) return new Response(JSON.stringify({ offers: [] }));
      if (url.includes('/api/notifications/test')) {
        return new Response(JSON.stringify({ sent: true, topic: 'homelab-resale' }));
      }
      return new Response(JSON.stringify({}));
    });

    renderAt('/');
    expect(await screen.findByText(/Double-Sale Conflict/i)).toBeInTheDocument();
    expect(await screen.findByText('Moog Sub 37')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Test ntfy/i }));
    await waitFor(() => {
      expect(screen.getByText(/homelab-resale/)).toBeInTheDocument();
    });
  });

  it('renders Offer Assisted Decision Card and submits Accept & Hold', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/dashboard')) return new Response(JSON.stringify({ openOffers: 1 }));
      if (url.includes('/api/offers/thr-1/respond')) {
        return new Response(
          JSON.stringify({ threadId: 'thr-1', decision: 'accept', reservationId: 'res-9' }),
        );
      }
      if (url.includes('/api/offers')) {
        return new Response(
          JSON.stringify({
            offers: [
              {
                thread: {
                  id: 'thr-1',
                  item_id: 'item-1',
                  item_title: 'Boss CE-2',
                  channel: 'ebay',
                  buyer_handle: 'tone_hunter',
                  status: 'open',
                  latest_buyer_offer_cents: 22500,
                  latest_seller_counter_cents: null,
                  version: 1,
                },
                decisionCard: {
                  channel: 'ebay',
                  bindingMode: 'binding_payment_pending',
                  nonBindingWarning: false,
                  offerGrossCents: 22500,
                  channelFeeCents: 3000,
                  estimatedNetCents: 19500,
                  estimatedProfitCents: 9500,
                  recommendedAction: 'ACCEPT',
                  rationale: 'Meets auto-accept threshold',
                },
              },
            ],
          }),
        );
      }
      return new Response(JSON.stringify({}));
    });

    renderAt('/offers');
    expect(await screen.findByText('Boss CE-2')).toBeInTheDocument();
    expect(screen.getByText('$195.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Accept & Hold/i }));
    await waitFor(() => {
      expect(screen.getByText(/res-9/)).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/offers/thr-1/respond',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
