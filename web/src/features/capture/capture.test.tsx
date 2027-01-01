import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildItem } from '@/shared/testing/fixtures';
import { apiError, mockApi, sentBodies } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const jpeg = (name: string) => new File([name], name, { type: 'image/jpeg' });
const choose = (files: File[]) =>
  fireEvent.change(screen.getByLabelText('Choose photos'), { target: { files } });

const uploaded = {
  photo: { id: 'p1', item_id: 'i1', mime_type: 'image/jpeg', size_bytes: 10, alt_tag: null },
};
const routes = [
  ['POST /api/items/n1/photos', uploaded],
  ['POST /api/items/i1/photos', uploaded],
  ['POST /api/items', { item: buildItem('n1', { title: 'Draft item' }) }],
  ['/api/items', { items: [buildItem('i1', { title: 'Juno 106' })] }],
] as const;

it('creates a draft for a new item and uploads every chosen photo to it', async () => {
  const spy = mockApi(routes);
  renderApp('/capture');
  fireEvent.click(await screen.findByRole('button', { name: 'New item' }));
  await screen.findByText(/Shooting: Draft item/);
  choose([jpeg('a.jpg'), jpeg('b.jpg')]);
  await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(2));
  expect(sentBodies(spy, 'POST', '/api/items/n1/photos')).toHaveLength(2);
});

it('adds photos to an existing item and clears it on Next item', async () => {
  const spy = mockApi(routes);
  renderApp('/capture');
  fireEvent.click(await screen.findByRole('button', { name: 'Juno 106' }));
  choose([jpeg('c.jpg')]);
  await screen.findByText('Uploaded');
  expect(sentBodies(spy, 'POST', '/api/items/i1/photos')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Next item' }));
  expect(screen.queryByLabelText('Choose photos')).not.toBeInTheDocument();
});

it('keeps a failed photo and uploads it again on Retry', async () => {
  let failures = 1;
  const spy = mockApi(routes);
  const reply = spy.getMockImplementation();
  spy.mockImplementation(async (input, init) =>
    typeof input === 'string' && input.endsWith('/photos') && failures-- > 0
      ? apiError('disk full')
      : (reply as typeof fetch)(input, init),
  );
  renderApp('/capture');
  fireEvent.click(await screen.findByRole('button', { name: 'Juno 106' }));
  choose([jpeg('d.jpg')]);
  expect(await screen.findByText('disk full')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry d.jpg' }));
  expect(await screen.findByText('Uploaded')).toBeInTheDocument();
});

it('saves a title and price on the item page', async () => {
  const spy = mockApi([
    ['PATCH /api/items/i1', { item: buildItem('i1') }],
    ['/api/items/i1', { item: buildItem('i1', { title: 'Draft item' }), photos: [] }],
    ['/api/items', { items: [] }],
    ['/api/locations', { locations: [] }],
  ]);
  renderApp('/items/i1');
  fireEvent.change(await screen.findByLabelText('Item title'), { target: { value: 'Boss DS-1' } });
  fireEvent.change(screen.getByLabelText('Item price ($)'), { target: { value: '45' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save details' }));
  await waitFor(() =>
    expect(sentBodies(spy, 'PATCH', '/api/items/i1')).toEqual([
      { title: 'Boss DS-1', listingPriceCents: 4500 },
    ]),
  );
});
