import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { buildItem } from '@/shared/testing/fixtures';
import { apiError, mockApi, sentBodies } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const photo = { id: 'ph1', item_id: 'i1', mime_type: 'image/jpeg', size_bytes: 10, alt_tag: null };
const detail = { item: buildItem('i1'), photos: [photo] };
const routes = [
  ['POST /api/photos/ph1/edit', { photo }],
  ['DELETE /api/photos/ph1', { deleted: true }],
  ['/api/items/i1', detail],
  ['/api/items', { items: [] }],
  ['/api/locations', { locations: [] }],
] as const;

const openEditor = async () => {
  renderApp('/items/i1');
  fireEvent.click(await screen.findByRole('button', { name: 'Edit photo 1' }));
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

it('sends the chosen rotation and crop, and an empty edit to restore', async () => {
  const spy = mockApi(routes);
  await openEditor();
  fireEvent.click(screen.getByRole('checkbox'));
  click(/Rotate/);
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Cut left' }), { key: 'PageUp' });
  click('Apply');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Restore original' })).toBeEnabled());
  click('Restore original');
  await waitFor(() =>
    expect(sentBodies(spy, 'POST', '/api/photos/ph1/edit')).toEqual([
      { auto: true, rotate: 90, crop: { top: 0, right: 0, bottom: 0, left: 10 } },
      {},
    ]),
  );
});

it('deletes only after the confirmation and closes the editor', async () => {
  const spy = mockApi(routes);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  await openEditor();
  click('Delete photo');
  expect(sentBodies(spy, 'DELETE', '/api/photos/ph1')).toHaveLength(0);
  click('Delete photo');
  await waitFor(() => expect(screen.queryByAltText('Photo being edited')).not.toBeInTheDocument());
  expect(confirm).toHaveBeenCalledTimes(2);
});

it('shows why an edit failed', async () => {
  mockApi([['POST /api/photos/ph1/edit', apiError('disk full')], ...routes]);
  await openEditor();
  click('Apply');
  expect(await screen.findByText('disk full')).toBeInTheDocument();
});
