import type { FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { ZodError } from 'zod';
import { DomainError, HTTP_STATUS } from '../errors.js';
import { redactSecrets } from '../logging/scrub.js';

const MAX_HTTP_ERROR_STATUS = 599;

const STATUS_ERROR_CODES: Readonly<Record<number, string>> = {
  [HTTP_STATUS.BAD_REQUEST]: 'BAD_REQUEST',
  [HTTP_STATUS.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HTTP_STATUS.FORBIDDEN]: 'FORBIDDEN',
  [HTTP_STATUS.NOT_FOUND]: 'NOT_FOUND',
  [HTTP_STATUS.CONFLICT]: 'CONFLICT',
  [HTTP_STATUS.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_ENTITY',
  [HTTP_STATUS.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
  [HTTP_STATUS.INTERNAL_SERVER_ERROR]: 'INTERNAL_ERROR',
  [HTTP_STATUS.BAD_GATEWAY]: 'BAD_GATEWAY',
  [HTTP_STATUS.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
};

export function attachErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err, req, reply) => {
    if (hasZodFastifySchemaValidationErrors(err)) {
      return sendValidationEnvelope(
        reply,
        req.id,
        err.validation.map((v) => v.message ?? 'Invalid input'),
      );
    }
    if (err instanceof ZodError) {
      return sendValidationEnvelope(
        reply,
        req.id,
        err.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      );
    }
    if (err instanceof DomainError) {
      if (err.httpStatus >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
        req.log.error(
          { event: 'http.error.domain', err, code: err.code },
          'domain error mapped to 5xx',
        );
      }
      return reply.code(err.httpStatus).send(formatDomainErrorReply(err, req.id));
    }
    return handleFallbackHttpError(err, req, reply);
  });
}

function sendValidationEnvelope(
  reply: { code: (s: number) => { send: (body: unknown) => unknown } },
  requestId: string,
  details: string[],
) {
  return reply.code(HTTP_STATUS.BAD_REQUEST).send({
    error: 'Validation failed',
    code: 'VALIDATION_ERROR',
    requestId,
    details,
  });
}

function formatDomainErrorReply(err: DomainError, requestId: string) {
  return {
    error: err.message,
    code: err.code,
    requestId,
    ...(err.details ? { details: err.details } : {}),
  };
}

function resolveHttpErrorStatus(err: unknown): number {
  const rawStatus =
    err && typeof err === 'object' ? (err as { statusCode?: unknown }).statusCode : undefined;
  return typeof rawStatus === 'number' &&
    Number.isInteger(rawStatus) &&
    rawStatus >= HTTP_STATUS.BAD_REQUEST &&
    rawStatus <= MAX_HTTP_ERROR_STATUS
    ? rawStatus
    : HTTP_STATUS.INTERNAL_SERVER_ERROR;
}

function handleFallbackHttpError(
  err: unknown,
  req: { id: string; log: { error: (o: object, msg: string) => void } },
  reply: { code: (s: number) => { send: (body: unknown) => unknown } },
) {
  const statusCode = resolveHttpErrorStatus(err);
  const code = STATUS_ERROR_CODES[statusCode] ?? 'HTTP_ERROR';
  if (statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    req.log.error({ event: 'http.error.unhandled', err, code }, 'unhandled server error');
    return reply.code(statusCode).send({ error: 'Internal server error', code, requestId: req.id });
  }
  const message = redactSecrets(err instanceof Error ? err.message : String(err));
  return reply.code(statusCode).send({ error: message, code, requestId: req.id });
}
