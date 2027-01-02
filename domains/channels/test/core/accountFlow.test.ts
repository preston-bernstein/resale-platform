import { describe, expect, it } from 'vitest';
import { DomainError } from '#generic/errors.js';
import { ACCOUNT_ERRORS } from '../../src/core/accountErrors.js';
import { failedResult, flowResult, viewEvents } from '../../src/core/accountFlow.js';

const running = {
  id: 1,
  channel: 'poshmark',
  flow_id: 'f1',
  action: 'sign_in',
  state: 'running' as const,
  code: null,
  message: null,
  created_at: new Date(0),
};
const HOUR = 3_600_000;
const STALE_AFTER = 600_000;

describe('viewEvents', () => {
  it('calls a long running flow interrupted and leaves a young one alone', () => {
    expect(viewEvents([running], new Date(HOUR))[0]).toMatchObject({
      state: 'failed',
      code: 'INTERRUPTED',
    });
    expect(viewEvents([running], new Date(1000))[0]?.state).toBe('running');
  });

  it('keeps the start of a flow that ended', () => {
    const ended = { ...running, id: 2, state: 'succeeded' as const };
    expect(viewEvents([ended, running], new Date(HOUR))[1]?.state).toBe('running');
  });
});

describe('viewEvents limits', () => {
  it('waits the full ten minutes from the start of the run', () => {
    const row = { ...running, created_at: new Date(HOUR) };
    expect(viewEvents([row], new Date(HOUR + STALE_AFTER))[0]?.state).toBe('running');
    expect(viewEvents([row], new Date(HOUR + STALE_AFTER + 1))[0]?.state).toBe('failed');
  });

  it('leaves a finished entry as it was, however old', () => {
    const done = { ...running, flow_id: null, state: 'succeeded' as const };
    expect(viewEvents([done], new Date(HOUR))[0]).toMatchObject({
      state: 'succeeded',
      code: null,
      title: null,
      fix: null,
    });
  });

  it('treats each entry without a flow on its own', () => {
    const alone = { ...running, flow_id: null };
    const done = { ...alone, id: 2, state: 'succeeded' as const };
    expect(viewEvents([done, alone], new Date(HOUR))[1]?.state).toBe('failed');
  });

  it('says what to do about a known problem', () => {
    expect(viewEvents([running], new Date(HOUR))[0]).toMatchObject({
      title: ACCOUNT_ERRORS['INTERRUPTED']?.title,
      fix: ACCOUNT_ERRORS['INTERRUPTED']?.fix,
    });
  });
});

describe('failedResult', () => {
  it('keeps the code and message of a typed error', () => {
    const refused = new DomainError('no', { code: 'REFUSED', httpStatus: 400, retryable: false });
    expect(failedResult(refused)).toEqual({ state: 'failed', code: 'REFUSED', message: 'no' });
  });

  it('hides the message of any other error', () => {
    expect(failedResult(new Error('secret'))).toEqual({ state: 'failed', code: 'INTERNAL' });
  });
});

describe('flowResult', () => {
  const quiet = { steps: [], submitted: true, dryRun: false, loggedIn: false, challenge: false };

  it('names the step that failed', () => {
    const steps = [{ id: 'email', action: 'fill' as const, outcome: 'failed' as const }];
    expect(flowResult('sign_in', { ...quiet, steps })).toMatchObject({
      code: 'STEP_FAILED',
      message: 'Step "email" failed',
    });
  });

  it('reports a bot wall and an unconfirmed sign-in as failures', () => {
    const steps = [
      { id: 'open', action: 'navigate' as const, outcome: 'done' as const, botWall: true },
    ];
    expect(flowResult('sign_in', { ...quiet, steps }).code).toBe('BOT_WALL');
    expect(flowResult('sign_in', quiet).code).toBe('LOGIN_NOT_CONFIRMED');
  });
});
