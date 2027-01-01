import { useMutation, useQueryClient } from '@tanstack/react-query';
import { accountEventsQuery, type FlowRequest, startFlow } from './api';
import { useAccountEvents } from './useAccountEvents';

/** Starts a sign-in or sign-up and follows it until it stops running. */
export function useAccountFlow(channel: string) {
  const client = useQueryClient();
  const start = useMutation({
    mutationFn: (request: FlowRequest) => startFlow(channel, request),
    onSuccess: () => client.invalidateQueries({ queryKey: accountEventsQuery().queryKey }),
  });
  const flowId = start.data?.flowId;
  const { events } = useAccountEvents(channel, Boolean(flowId));
  const latest = events.find((event) => event.flowId === flowId);
  return { start, flowId, latest };
}
