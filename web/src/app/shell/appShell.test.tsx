import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { mockApi } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const counts = {
  openManualTasks: 0,
  urgentDelistTasks: 1,
  openConflicts: 1,
  pendingSyncJobs: 0,
  openOffers: 3,
  activeReservations: 0,
  expiredReservations: 2,
  degradedChannels: 0,
};

it('sums urgent counts on Queue and shows open offers on Offers', async () => {
  mockApi([['/api/dashboard', counts]]);
  renderApp('/intake');
  expect(await screen.findByText('4')).toHaveClass('bg-destructive-highlight');
  expect(screen.getByText('3')).toHaveClass('bg-warning-highlight');
});

it('shows no badges without counts and links every destination twice', async () => {
  mockApi([['/api/dashboard', {}]]);
  renderApp('/channels');
  expect(await screen.findAllByRole('link', { name: /Queue/ })).toHaveLength(2);
  expect(screen.queryByText('0')).not.toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: /Channels/ })).toHaveLength(2);
});

it('links NocoDB in the sidebar and the mobile header', async () => {
  mockApi([['/api/dashboard', {}]]);
  renderApp('/offers');
  const links = await screen.findAllByRole('link', { name: /NocoDB/ });
  expect(links).toHaveLength(2);
  for (const link of links) expect(link).toHaveAttribute('target', '_blank');
});

it('redirects unknown paths to the queue', async () => {
  mockApi([['/api/dashboard', {}]]);
  renderApp('/nonexistent');
  expect(await screen.findByRole('heading', { name: 'Action Queue' })).toBeInTheDocument();
});
