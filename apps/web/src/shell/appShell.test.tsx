import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { mockApi } from '../testing/mockApi';
import { renderApp } from '../testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const counts = { urgentDelistTasks: 1, openConflicts: 1, expiredReservations: 2, openOffers: 3 };

it('sums urgent counts on Queue and shows open offers on Offers', async () => {
  mockApi([['/api/dashboard', counts]]);
  renderApp('/intake');
  expect(await screen.findByText('4')).toHaveClass('bg-rose-500');
  expect(screen.getByText('3')).toHaveClass('bg-amber-500');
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
