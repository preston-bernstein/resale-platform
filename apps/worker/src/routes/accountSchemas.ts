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
