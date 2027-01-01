export interface AccountErrorHelp {
  readonly title: string;
  readonly fix: string;
}

const help = (title: string, fix: string): AccountErrorHelp => ({ title, fix });

/** Every problem an account action can report, in the words the operator reads. */
export const ACCOUNT_ERRORS: Readonly<Record<string, AccountErrorHelp>> = {
  CHALLENGE: help(
    'The marketplace wants a human check',
    'Complete the CAPTCHA or two-factor step on the marketplace, then try again.',
  ),
  DRY_RUN: help(
    'Filled in, not submitted',
    'Dry run is on, so the last button was not pressed. Turn it off to submit for real.',
  ),
  VERIFY_ACCOUNT: help(
    'Confirm the new account',
    'Open the email or text from the marketplace, confirm, then sign in here.',
  ),
  LOGIN_NOT_CONFIRMED: help(
    'Sign-in was not confirmed',
    'Check the email and password, then try again.',
  ),
  STEP_FAILED: help(
    'The marketplace page did not match',
    'The site likely changed its page. Finish on the marketplace and report the step.',
  ),
  INTERRUPTED: help('The run was interrupted', 'Start it again.'),
  BOT_WALL: help('The marketplace blocked the browser', 'Wait an hour, then try again.'),
  CONNECTOR_NOT_CONFIGURED: help(
    'Automation is not set up on the server',
    'Set the browser service address and token.',
  ),
  CONNECTOR_GATING: help(
    'This connection is paused',
    'Check consent and wait for the cool-down to end.',
  ),
  CONNECTOR_RATE_LIMITED: help('Too many requests', 'Wait, then try again.'),
  CONNECTOR_AUTH_REVOKED: help('The marketplace removed access', 'Connect the account again.'),
  SIDECAR_UNAVAILABLE: help('The browser service did not answer', 'Check that it is running.'),
  SIDECAR_TIMEOUT: help('A page took too long', 'Try again.'),
  SIDECAR_NOT_FOUND: help(
    'The browser service is out of date',
    'Rebuild the browser service, then try again.',
  ),
  SIDECAR_REJECTED: help('The browser service refused a step', 'Check the details and try again.'),
  SIDECAR_ERROR: help('The browser service failed', 'Check its log, then try again.'),
  CONNECTION_TEST_FAILED: help('The connection test failed', 'Read the message, then reconnect.'),
  VALIDATION_ERROR: help('Something entered is not valid', 'Correct the field named below.'),
  CONNECTION_NOT_FOUND: help('No connection yet', 'Connect the account first.'),
  LOGIN_NOT_SAVED: help('No saved login', 'Enter the account email and password.'),
  INTERNAL: help('Something went wrong on the server', 'Try again. The server log has the detail.'),
};
