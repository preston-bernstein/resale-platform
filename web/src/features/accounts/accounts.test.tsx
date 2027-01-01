import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountPanel } from './AccountPanel';
import { ErrorCatalog } from './ErrorCatalog';
import { buildChannel } from '@/shared/testing/fixtures';
import { apiError, mockApi, sentBodies } from '@/shared/testing/mockApi';
import { renderWithQuery } from '@/shared/testing/renderApp';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const automation = { dryRun: true };
const poshmark = buildChannel('poshmark', { tier: 2, authMethod: 'assisted', automation });
const event = (state: string, extra: object = {}) => ({
  id: 1,
  channel: 'poshmark',
  flowId: 'f1',
  action: 'sign_in',
  state,
  code: null,
  message: null,
  title: null,
  fix: null,
  at: '2027-01-01T00:00:00.000Z',
  ...extra,
});

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submitSignIn() {
  fireEvent.click(screen.getByRole('button', { name: 'Connect account' }));
  fill('Email', 'seller@example.com');
  fill('Password', 'hunter2hunter2');
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('connect account', () => {
  it('starts a background sign-in and shows what to do when it needs you', async () => {
    const waiting = event('needs_user', { code: 'CHALLENGE', title: 'Human check', fix: 'Do the CAPTCHA.' });
    const spy = mockApi([
      ['POST /api/channels/poshmark/account/flows', { flowId: 'f1' }],
      ['/api/account/events', { events: [waiting] }],
    ]);
    renderWithQuery(<AccountPanel channel={poshmark} />);
    submitSignIn();
    expect(await screen.findByText('Human check')).toBeInTheDocument();
    expect(screen.getByText('Do the CAPTCHA.')).toBeInTheDocument();
    expect(sentBodies(spy, 'POST', '/api/channels/poshmark/account/flows')).toEqual([
      { kind: 'sign_in', email: 'seller@example.com', password: 'hunter2hunter2', consent: true },
    ]);
  });

  it('asks for the extra fields a new account needs and shows a refused request', async () => {
    mockApi([['POST /api/channels/poshmark/account/flows', apiError('No master key')]]);
    renderWithQuery(<AccountPanel channel={poshmark} />);
    fireEvent.click(screen.getByRole('button', { name: 'Connect account' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    for (const label of ['Email', 'Password', 'Username', 'First name', 'Last name']) fill(label, 'a@b.co');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Create my account' }));
    expect(await screen.findByText('No master key')).toBeInTheDocument();
  });

  it('lists the history of this marketplace only', async () => {
    mockApi([
      ['/api/account/events', { events: [event('succeeded'), event('failed', { id: 2, channel: 'mercari', action: 'test' })] }],
    ]);
    renderWithQuery(<AccountPanel channel={poshmark} />);
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    expect(await screen.findByText('Sign in')).toBeInTheDocument();
    expect(screen.queryByText('Connection test')).not.toBeInTheDocument();
  });

  it('offers no automated connect where there is no automation', () => {
    renderWithQuery(<AccountPanel channel={buildChannel('ebay')} />);
    expect(screen.queryByRole('button', { name: 'Connect account' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
  });
});

it('shows every error the server can report', async () => {
  mockApi([['/api/account/errors', { errors: [{ code: 'DRY_RUN', title: 'Filled in', fix: 'Turn it off.' }] }]]);
  renderWithQuery(<ErrorCatalog />);
  fireEvent.click(screen.getByRole('button', { name: 'All possible errors' }));
  expect(await screen.findByText('Filled in')).toBeInTheDocument();
});
