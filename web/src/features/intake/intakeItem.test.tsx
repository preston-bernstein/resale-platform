import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildItem, buildPhoto } from '@/shared/testing/fixtures';
import { mockApi, sentBodies } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const detail = {
  item: buildItem('i1', { title: 'Juno 106', listing_price_cents: 15000, floor_price_cents: null }),
  photos: [
    buildPhoto('ph1', null),
    buildPhoto('ph2', 'side view'),
  ],
};
const routes = [
  ['/api/items/i1/cross-list', { queuedApiJobs: 2, createdManualTasks: ['a'] }],
  ['/api/items/i1/photos', { photo: buildPhoto('p9', null) }],
  ['/api/items/i1', detail],
  ['/api/items', { items: [] }],
  ['/api/locations', { locations: [] }],
] as const;

it('shows the selected item with its prices and photos', async () => {
  mockApi(routes);
  renderApp('/items/i1');
  expect(await screen.findByText('Selected Item')).toBeInTheDocument();
  expect(screen.getByText(/Status: active/)).toHaveTextContent('Ask: $150.00 · Floor: —');
  expect(screen.getByAltText('Juno 106')).toHaveAttribute('src', expect.stringContaining('/api/media/ph1'));
  expect(screen.getByAltText('side view')).toHaveAttribute('src', expect.stringContaining('/api/media/ph2'));
});

it('cross-lists to the toggled channels', async () => {
  const spy = mockApi(routes);
  renderApp('/items/i1');
  await screen.findByText('Selected Item');
  fireEvent.click(screen.getByRole('button', { name: 'ebay' }));
  fireEvent.click(screen.getByRole('button', { name: 'reverb' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cross-List (2)' }));
  const done = 'Cross-listed! 2 API job(s) queued, 1 Tier-2 Copy Kit(s) created.';
  expect(await screen.findByText(done)).toBeInTheDocument();
  expect(sentBodies(spy, 'POST', '/api/items/i1/cross-list')).toEqual([
    { channels: ['fb_marketplace', 'reverb'] },
  ]);
});

it('disables cross-listing when no channel is selected', async () => {
  mockApi(routes);
  renderApp('/items/i1');
  await screen.findByText('Selected Item');
  fireEvent.click(screen.getByRole('button', { name: 'ebay' }));
  fireEvent.click(screen.getByRole('button', { name: 'fb_marketplace' }));
  expect(screen.getByRole('button', { name: 'Cross-List (0)' })).toBeDisabled();
});

it('uploads a photo as base64 with its file name', async () => {
  const spy = mockApi(routes);
  renderApp('/items/i1');
  await screen.findByText('Selected Item');
  const file = new File(['abc'], 'p.png', { type: 'image/png' });
  fireEvent.change(screen.getByLabelText(/Add Photo/), { target: { files: [file] } });
  expect(await screen.findByText('Photo uploaded (EXIF & GPS stripped server-side).')).toBeInTheDocument();
  await waitFor(() =>
    expect(sentBodies(spy, 'POST', '/api/items/i1/photos')).toEqual([
      { dataBase64: 'YWJj', altTag: 'p.png' },
    ]),
  );
});
