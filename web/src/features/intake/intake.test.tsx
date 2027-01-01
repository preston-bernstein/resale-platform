import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildItem } from '@/shared/testing/fixtures';
import { apiError, mockApi, sentBodies } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const items = Array.from({ length: 12 }, (_, k) => buildItem(`x${k}`));
const baseRoutes = [
  ['/api/locations', { locations: [{ id: 'l1', code: 'A1', label: 'Shelf' }] }],
  ['/api/items', { items }],
] as const;

function typeInto(el: HTMLElement, value: string) {
  fireEvent.change(el, { target: { value } });
}

it('lists the ten most recent items with manage links', async () => {
  mockApi(baseRoutes);
  renderApp('/intake');
  expect(await screen.findByText('Item x0')).toBeInTheDocument();
  expect(screen.queryByText('Item x10')).not.toBeInTheDocument();
  const manage = screen.getAllByRole('link', { name: /Manage/ });
  expect(manage).toHaveLength(10);
  expect(manage[0]).toHaveAttribute('href', '/items/x0');
});

it('creates an item from the form and reports it', async () => {
  const spy = mockApi([['POST /api/items', { item: buildItem('new1', { title: 'My Synth' }) }], ...baseRoutes]);
  renderApp('/intake');
  await screen.findByText('Item x0');
  typeInto(screen.getByPlaceholderText(/Juno-106/), 'My Synth');
  typeInto(screen.getByRole('combobox', { name: /Category/ }), 'book');
  typeInto(screen.getByPlaceholderText('50.00'), '$12.5');
  typeInto(screen.getByPlaceholderText('150.00'), '100');
  typeInto(screen.getByRole('combobox', { name: /Bin Location/ }), 'l1');
  fireEvent.click(screen.getByRole('button', { name: 'Save Item' }));
  expect(await screen.findByText('Created "My Synth". Snap photos or cross-list below.')).toBeInTheDocument();
  expect(sentBodies(spy, 'POST', '/api/items')[0]).toEqual({
    title: 'My Synth',
    category: 'book',
    description: null,
    locationId: 'l1',
    acquisitionCostCents: 1250,
    listingPriceCents: 10000,
    floorPriceCents: null,
  });
});

it('does not submit a blank title', async () => {
  const spy = mockApi(baseRoutes);
  renderApp('/intake');
  await screen.findByText('Item x0');
  typeInto(screen.getByPlaceholderText(/Juno-106/), '   ');
  fireEvent.submit(screen.getByRole('button', { name: 'Save Item' }).closest('form')!);
  expect(sentBodies(spy, 'POST', '/api/items')).toEqual([]);
});

it('shows the server message when saving fails', async () => {
  mockApi([['POST /api/items', apiError('db down')], ...baseRoutes]);
  renderApp('/intake');
  await screen.findByText('Item x0');
  typeInto(screen.getByPlaceholderText(/Juno-106/), 'Thing');
  fireEvent.click(screen.getByRole('button', { name: 'Save Item' }));
  expect(await screen.findByText('Error: db down')).toBeInTheDocument();
});

it('looks up a Discogs id or an ISBN and fills the title', async () => {
  const spy = mockApi([['/api/catalog/lookup', { kind: 'x', result: { title: 'Looked Up' } }], ...baseRoutes]);
  renderApp('/intake');
  await screen.findByText('Item x0');
  typeInto(screen.getByPlaceholderText(/9780143127550/), ' 249504 ');
  fireEvent.click(screen.getByRole('button', { name: /Lookup/ }));
  expect(await screen.findByText('Catalog metadata loaded into intake form.')).toBeInTheDocument();
  expect(screen.getByPlaceholderText(/Juno-106/)).toHaveValue('Looked Up');
  typeInto(screen.getByPlaceholderText(/9780143127550/), '9780143127550');
  fireEvent.click(screen.getByRole('button', { name: /Lookup/ }));
  await waitFor(() => expect(spy).toHaveBeenCalledWith('/api/catalog/lookup?isbn=9780143127550', expect.anything()));
  expect(spy).toHaveBeenCalledWith('/api/catalog/lookup?discogsReleaseId=249504', expect.anything());
});

it('reports a lookup with no match and a lookup error', async () => {
  mockApi([
    ['/api/catalog/lookup?isbn=0000000000', { kind: 'isbn', result: null }],
    ['/api/catalog/lookup', apiError('lookup bad')],
    ...baseRoutes,
  ]);
  renderApp('/intake');
  await screen.findByText('Item x0');
  typeInto(screen.getByPlaceholderText(/9780143127550/), '0000000000');
  fireEvent.click(screen.getByRole('button', { name: /Lookup/ }));
  expect(await screen.findByText('No catalog match found.')).toBeInTheDocument();
  typeInto(screen.getByPlaceholderText(/9780143127550/), 'bad');
  fireEvent.click(screen.getByRole('button', { name: /Lookup/ }));
  expect(await screen.findByText('Lookup error: lookup bad')).toBeInTheDocument();
});
