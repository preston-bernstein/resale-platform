import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildOffer, buildTask } from '@/shared/testing/fixtures';
import { mockApi } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const urgentCounts = {
  openManualTasks: 2,
  urgentDelistTasks: 1,
  openConflicts: 1,
  pendingSyncJobs: 0,
  openOffers: 1,
  activeReservations: 0,
  expiredReservations: 0,
  degradedChannels: 0,
};

it('Companion Operator PWA renders Action Queue counts, urgent banners, and triggers Test ntfy push', async () => {
  mockApi([
    ['/api/dashboard', urgentCounts],
    [
      '/api/tasks',
      {
        tasks: [
          buildTask('task-1', {
            item_title: 'Moog Sub 37',
            channel: 'fb_marketplace',
            task_type: 'delist',
            urgency: 'urgent',
          }),
        ],
      },
    ],
    ['/api/offers', { offers: [] }],
    ['/api/notifications/test', { sent: true, topic: 'homelab-resale' }],
  ]);

  renderApp('/');
  expect(await screen.findByText(/Double-Sale Conflict/i)).toBeInTheDocument();
  expect(await screen.findByText('Moog Sub 37')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Test ntfy/i }));
  await waitFor(() => {
    expect(screen.getByText(/homelab-resale/)).toBeInTheDocument();
  });
});

const bossOffer = buildOffer('thr-1', {
  nonBindingWarning: false,
  recommendedAction: 'ACCEPT',
  rationale: 'Meets auto-accept threshold',
});

it('Companion Operator PWA renders Offer Assisted Decision Card and submits Accept & Hold', async () => {
  const fetchSpy = mockApi([
    ['/api/dashboard', urgentCounts],
    ['/api/offers/thr-1/respond', { threadId: 'thr-1', decision: 'accept', reservationId: 'res-9' }],
    ['/api/offers', { offers: [bossOffer] }],
  ]);

  renderApp('/offers');
  expect(await screen.findByText('Offer item thr-1')).toBeInTheDocument();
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
