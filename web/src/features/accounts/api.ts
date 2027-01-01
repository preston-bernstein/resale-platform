import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { apiRequest } from '@/shared/api/request';

const eventSchema = z.object({
  id: z.number(),
  channel: z.string(),
  flowId: z.string().nullable(),
  action: z.string(),
  state: z.enum(['running', 'needs_user', 'succeeded', 'failed']),
  code: z.string().nullable(),
  message: z.string().nullable(),
  title: z.string().nullable(),
  fix: z.string().nullable(),
  at: z.string(),
});

export type AccountEvent = z.infer<typeof eventSchema>;

const errorSchema = z.object({ code: z.string(), title: z.string(), fix: z.string() });

export type FlowKind = 'sign_in' | 'sign_up';

export type FlowRequest = { kind: FlowKind; consent: boolean } & Record<string, string | boolean>;

export const startFlow = (channel: string, body: FlowRequest) =>
  apiRequest(
    `/api/channels/${encodeURIComponent(channel)}/account/flows`,
    z.object({ flowId: z.string() }),
    { method: 'POST', body: JSON.stringify(body) },
  );

export const accountEventsQuery = () =>
  queryOptions({
    queryKey: ['account-events'],
    queryFn: () => apiRequest('/api/account/events', z.object({ events: z.array(eventSchema) })),
  });

export const accountErrorsQuery = () =>
  queryOptions({
    queryKey: ['account-errors'],
    queryFn: () => apiRequest('/api/account/errors', z.object({ errors: z.array(errorSchema) })),
  });
