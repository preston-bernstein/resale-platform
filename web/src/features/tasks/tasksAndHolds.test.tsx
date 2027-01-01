import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildConflict, buildReservation, buildTask } from '@/shared/testing/fixtures';
import { mockApi, sentBodies } from '@/shared/testing/mockApi';
import { renderApp } from '@/shared/testing/renderApp';

const writeText = vi.fn((_text: string) => Promise.resolve());

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});
afterEach(() => {
  cleanup();
  writeText.mockClear();
  vi.restoreAllMocks();
});

const publishTask = buildTask('t1', {
  item_title: 'Moog Sub 37',
  urgency: 'urgent',
  external_url: 'https://x.test/listing',
  payload_snapshot: { title: 'Kit Title', description: 'Kit desc', askPriceUsd: '$120.00' },
});
const delistTask = buildTask('t2', { task_type: 'delist', item_title: 'Boss CE-2' });
const routes = [
  ['/api/tasks/t1/complete', { reconciled: true }],
  ['/api/tasks', { tasks: [publishTask, delistTask] }],
  ['/api/conflicts/cf1/resolve', { resolved: true }],
  ['/api/conflicts', { conflicts: [buildConflict('cf1')] }],
  ['/api/reservations/r1/release', { released: true }],
  ['/api/reservations', { reservations: [buildReservation('r1')] }],
] as const;

it('shows tasks, holds and conflicts', async () => {
  mockApi(routes);
  renderApp('/tasks');
  expect(await screen.findByText('Moog Sub 37')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Open Listing/ })).toHaveAttribute('href', 'https://x.test/listing');
  expect(screen.getByText('Open Double-Sale Conflicts')).toBeInTheDocument();
  expect(screen.getByText('Held pedal')).toBeInTheDocument();
  expect(screen.getByText(/Buyer · \$90.00/)).toBeInTheDocument();
});

it('copies the kit title, description and price', async () => {
  mockApi(routes);
  renderApp('/tasks');
  await screen.findByText('Moog Sub 37');
  fireEvent.click(screen.getByRole('button', { name: /Copy Title/ }));
  expect(await screen.findByText('Copied title to clipboard')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Copy Description/ }));
  fireEvent.click(screen.getByRole('button', { name: /Copy \$120\.00/ }));
  expect(await screen.findByText('Copied price to clipboard')).toBeInTheDocument();
  expect(writeText.mock.calls.map(([text]) => text)).toEqual(['Kit Title', 'Kit desc', '$120.00']);
});

it('completes a task with the trimmed listing URL', async () => {
  const spy = mockApi(routes);
  renderApp('/tasks');
  await screen.findByText('Moog Sub 37');
  fireEvent.change(screen.getByPlaceholderText(/live listing URL/), { target: { value: ' https://l.test/x ' } });
  fireEvent.click(screen.getAllByRole('button', { name: /Complete & Reconcile/ })[0]!);
  expect(await screen.findByText('Task completed and reconciled.')).toBeInTheDocument();
  expect(sentBodies(spy, 'POST', '/api/tasks/t1/complete')).toEqual([{ submittedExternalUrl: 'https://l.test/x' }]);
});

it('resolves a conflict with a default or typed note', async () => {
  const spy = mockApi(routes);
  renderApp('/tasks');
  await screen.findByText('Double sold synth');
  fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
  expect(await screen.findByText('Double-sale conflict marked resolved.')).toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText(/Resolution note/), { target: { value: ' Refunded ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
  await vi.waitFor(() => expect(sentBodies(spy, 'POST', '/api/conflicts/cf1/resolve')).toHaveLength(2));
  expect(sentBodies(spy, 'POST', '/api/conflicts/cf1/resolve')).toEqual([
    { resolutionNote: 'Resolved by operator' },
    { resolutionNote: 'Refunded' },
  ]);
});

it('releases a reservation', async () => {
  mockApi(routes);
  renderApp('/tasks');
  await screen.findByText('Held pedal');
  fireEvent.click(screen.getByRole('button', { name: /Release & Resume Online/ }));
  expect(await screen.findByText('Reservation released and online listings resumed.')).toBeInTheDocument();
});

it('filters by the task or reservation id in the URL', async () => {
  mockApi(routes);
  renderApp('/tasks/t2');
  expect(await screen.findByText('Boss CE-2')).toBeInTheDocument();
  expect(screen.queryByText('Moog Sub 37')).not.toBeInTheDocument();
  cleanup();
  renderApp('/reservations/zzz');
  expect(await screen.findByText('No active reservations.')).toBeInTheDocument();
});
