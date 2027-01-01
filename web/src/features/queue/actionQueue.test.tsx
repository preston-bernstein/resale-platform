import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildOffer, buildTask } from '@/shared/testing/fixtures';
import { apiError, mockApi } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const counts = {
  openManualTasks: 2,
  urgentDelistTasks: 1,
  openConflicts: 2,
  pendingSyncJobs: 0,
  openOffers: 1,
  activeReservations: 0,
  expiredReservations: 0,
  degradedChannels: 3,
};

it('shows counts with tone, the conflict banner and the urgent task list', async () => {
  mockApi([
    ['/api/dashboard', counts],
    ['/api/tasks', { tasks: [buildTask('u1', { urgency: 'urgent', task_type: 'delist' }), buildTask('n1')] }],
    ['/api/offers', { offers: [buildOffer('a', { estimatedNetCents: 19500 })] }],
  ]);
  renderApp('/');
  expect(await screen.findByText(/2 Double-Sale Conflict/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Urgent Delists/ })).toHaveClass('border-destructive-muted');
  expect(screen.getByRole('link', { name: /Open Offers/ })).toHaveClass('border-warning-border');
  expect(screen.getByRole('link', { name: /Expired Holds/ })).toHaveClass('border-border');
  expect(screen.getByText('Delist from poshmark immediately')).toBeInTheDocument();
  expect(screen.queryByText('Task item n1')).not.toBeInTheDocument();
  expect(screen.getByText(/Est\. Net \$195\.00/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Review' })).toHaveAttribute('href', '/offers/a');
});

it('shows the empty states and a placeholder while loading', async () => {
  mockApi([
    ['/api/tasks', { tasks: [] }],
    ['/api/offers', { offers: [] }],
  ]);
  renderApp('/');
  expect(screen.getAllByText('…')).toHaveLength(4);
  expect(await screen.findByText('All clear — no urgent manual delists pending.')).toBeInTheDocument();
  expect(screen.getByText('No active buyer offers waiting for review.')).toBeInTheDocument();
});

it('reports a failed test push', async () => {
  mockApi([['POST /api/notifications/test', apiError('ntfy down')]]);
  renderApp('/');
  fireEvent.click(screen.getByRole('button', { name: 'Test ntfy' }));
  expect(await screen.findByText('Push failed: ntfy down')).toBeInTheDocument();
});
