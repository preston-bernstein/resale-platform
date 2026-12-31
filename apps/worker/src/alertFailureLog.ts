import type { AlertSink } from '#generic/ntfy.js';

export interface AlertFailureLog {
  warn(fields: object, msg: string): void;
}

/**
 * Wraps a sink so every failed send writes one warning. Callers such as `trySendAlert` swallow
 * the error, so without this a lost alert leaves no trace.
 */
export function withAlertFailureLog(sink: AlertSink, log: AlertFailureLog): AlertSink {
  return {
    send: async (message) => {
      try {
        await sink.send(message);
      } catch (err) {
        log.warn(
          {
            event: 'alert.send.failed',
            outcome: 'failed',
            priority: message.priority ?? 'default',
            err,
          },
          'alert was not delivered',
        );
        throw err;
      }
    },
  };
}
