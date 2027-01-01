import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildOffer } from '@/shared/testing/fixtures';
import { apiError, mockApi, sentBodies } from '@/shared/testing/mockApi';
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

const rich = buildOffer('a', {
  nonBindingWarning: true,
  recommendedAction: 'COUNTER',
  estimatedProfitCents: -500,
  suggestedCounterCents: 25000,
  cannedLocalReply: 'Can do 250 pickup',
});
const routes = [
  ['/api/offers/a/respond', { threadId: 'a', decision: 'counter' }],
  ['/api/offers', { offers: [rich, buildOffer('b', null)] }],
] as const;

it('shows the decision card with fees, net and the non-binding warning', async () => {
  mockApi(routes);
  renderApp('/offers');
  expect(await screen.findByText('Offer item a')).toBeInTheDocument();
  expect(screen.getByText('Rec: COUNTER')).toBeInTheDocument();
  expect(screen.getByText('-$30.00')).toBeInTheDocument();
  expect(screen.getByText('-$5.00')).toHaveClass('text-destructive-emphasis');
  expect(screen.getByText(/Non-binding channel/)).toBeInTheDocument();
  expect(screen.getAllByLabelText('Counter price USD')[0]).toHaveValue('250.00');
});

it('sends a counter in cents and ignores an unparseable one', async () => {
  const spy = mockApi(routes);
  renderApp('/offers');
  await screen.findByText('Offer item a');
  const inputs = screen.getAllByLabelText('Counter price USD');
  fireEvent.change(inputs[0]!, { target: { value: '$199.5' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Counter' })[0]!);
  expect(await screen.findByText('Offer decision "counter" recorded.')).toBeInTheDocument();
  fireEvent.change(inputs[1]!, { target: { value: 'abc' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Counter' })[1]!);
  expect(sentBodies(spy, 'POST', '/api/offers/a/respond')).toEqual([
    { expectedVersion: 3, decision: 'counter', counterCents: 19950 },
  ]);
});

it('declines an offer and reports server errors', async () => {
  mockApi([['/api/offers/a/respond', apiError('stale version', 409)], ...routes]);
  renderApp('/offers');
  await screen.findByText('Offer item a');
  fireEvent.click(screen.getAllByRole('button', { name: /Decline/ })[0]!);
  expect(await screen.findByText('Error: stale version')).toBeInTheDocument();
});

it('copies the canned reply and flips the button label', async () => {
  mockApi(routes);
  renderApp('/offers');
  await screen.findByText('Offer item a');
  fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  expect(writeText).toHaveBeenCalledWith('Can do 250 pickup');
});

it('filters to one thread and shows the empty state', async () => {
  mockApi(routes);
  renderApp('/offers/b');
  expect(await screen.findByText('Offer item b')).toBeInTheDocument();
  expect(screen.queryByText('Offer item a')).not.toBeInTheDocument();
  cleanup();
  renderApp('/offers/zzz');
  expect(await screen.findByText('No open buyer offers right now.')).toBeInTheDocument();
});
