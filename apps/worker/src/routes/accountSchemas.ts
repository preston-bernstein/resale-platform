import { z } from 'zod';
import { channelIdSchema } from './channelsSchemas.js';

const MAX_FIELD_LENGTH = 200;
const optionalText = z.string().trim().min(1).max(MAX_FIELD_LENGTH).optional();

export const START_ACCOUNT_FLOW_SCHEMA = {
  operationId: 'startChannelAccountFlow',
  tags: ['Channels'],
  description:
    'Saves the marketplace login encrypted, then signs in or signs up in the background. Returns at once with the flow to follow.',
  params: z.object({ channel: channelIdSchema }),
  body: z.object({
    kind: z.enum(['sign_in', 'sign_up']),
    email: z.string().trim().email(),
    password: z.string().min(1).max(MAX_FIELD_LENGTH),
    username: optionalText,
    firstName: optionalText,
    lastName: optionalText,
    consent: z.literal(true),
  }),
};

export const LIST_ACCOUNT_EVENTS_SCHEMA = {
  operationId: 'listAccountEvents',
  tags: ['Channels'],
  description:
    'The newest account events of every marketplace, with what to do about each problem.',
};

export const LIST_ACCOUNT_ERRORS_SCHEMA = {
  operationId: 'listAccountErrors',
  tags: ['Channels'],
  description: 'Every account problem this server can report.',
};
