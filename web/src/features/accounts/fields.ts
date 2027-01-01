import type { FlowKind } from './api';

export interface AccountField {
  name: string;
  label: string;
  type: 'email' | 'password' | 'text';
  autoComplete: string;
}

const EMAIL: AccountField = { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' };
const password = (autoComplete: string): AccountField => ({
  name: 'password',
  label: 'Password',
  type: 'password',
  autoComplete,
});
const text = (name: string, label: string, autoComplete: string): AccountField => ({
  name,
  label,
  type: 'text',
  autoComplete,
});

export const FLOWS: Readonly<Record<FlowKind, { tab: string; action: string; fields: readonly AccountField[] }>> =
  {
    sign_in: { tab: 'I have an account', action: 'Sign in', fields: [EMAIL, password('current-password')] },
    sign_up: {
      tab: 'Create account',
      action: 'Create my account',
      fields: [
        EMAIL,
        password('new-password'),
        text('username', 'Username', 'username'),
        text('firstName', 'First name', 'given-name'),
        text('lastName', 'Last name', 'family-name'),
      ],
    },
  };
