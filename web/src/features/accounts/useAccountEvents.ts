import { useQuery } from '@tanstack/react-query';
import { accountEventsQuery } from './api';

const POLL_MS = 1500;

/** The history of one marketplace, newest first. Polls only while `watching` a run. */
export function useAccountEvents(channel: string, watching = false) {
  const query = useQuery({
    ...accountEventsQuery(),
    refetchInterval: watching ? POLL_MS : false,
  });
  const events = (query.data?.events ?? []).filter((event) => event.channel === channel);
  return { events, error: query.error };
}
