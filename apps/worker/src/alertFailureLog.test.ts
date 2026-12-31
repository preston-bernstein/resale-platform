import { describe, expect, it } from 'vitest';
import { InMemoryAlertSink, trySendAlert } from '#generic/ntfy.js';
import { withAlertFailureLog } from './alertFailureLog.js';

const MESSAGE = { title: 't', body: 'b', priority: 'high' as const };

function capturingLog() {
  const warnings: object[] = [];
  return { warnings, warn: (fields: object) => void warnings.push(fields) };
}

describe('apps/worker/withAlertFailureLog', () => {
  it('warns once when a send fails, and still reports the failure to the caller', async () => {
    const failure = new Error('ntfy publish failed with status 500');
    const log = capturingLog();
    const sink = withAlertFailureLog({ send: () => Promise.reject(failure) }, log);
    await expect(trySendAlert(sink, MESSAGE)).resolves.toBe(failure.message);
    expect(log.warnings).toStrictEqual([
      { event: 'alert.send.failed', outcome: 'failed', priority: 'high', err: failure },
    ]);
  });

  it('delivers the message and logs nothing when the send succeeds', async () => {
    const log = capturingLog();
    const inner = new InMemoryAlertSink();
    await withAlertFailureLog(inner, log).send(MESSAGE);
    expect(inner.messages).toStrictEqual([MESSAGE]);
    expect(log.warnings).toStrictEqual([]);
  });
});
