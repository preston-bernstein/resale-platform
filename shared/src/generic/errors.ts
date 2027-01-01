export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  REQUEST_TIMEOUT: 408,
  CONFLICT: 409,
  PRECONDITION_FAILED: 412,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
} as const;

export interface DomainErrorOptions {
  code: string;
  httpStatus: number;
  retryable?: boolean;
  details?: Record<string, unknown> | undefined;
  cause?: unknown;
}

/**
 * Base typed error for all domain and infrastructure failures.
 * Automatically translated by Fastify's `attachErrorHandler` into the standard
 * `{ error, code, requestId, details? }` envelope with the declared `httpStatus`.
 */
export class DomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(message: string, options: DomainErrorOptions) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.code = options.code;
    this.httpStatus = options.httpStatus;
    this.retryable = options.retryable ?? false;
    if (options.details !== undefined) {
      this.details = options.details;
    }
  }
}

export class ValidationError extends DomainError {
  constructor(
    message: string,
    details?: Record<string, unknown>,
    code = 'VALIDATION_ERROR',
    cause?: unknown,
  ) {
    super(message, { code, httpStatus: HTTP_STATUS.BAD_REQUEST, details, cause });
  }
}

export class NotFoundError extends DomainError {
  constructor(entity: string, id: string, code = 'NOT_FOUND') {
    super(`${entity} ${id} not found`, {
      code,
      httpStatus: HTTP_STATUS.NOT_FOUND,
      details: { entity, id },
    });
  }
}

export class ConflictError extends DomainError {
  constructor(
    message: string,
    code = 'CONFLICT',
    details?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(message, { code, httpStatus: HTTP_STATUS.CONFLICT, details, cause });
  }
}

export class InvalidTransitionError extends DomainError {
  constructor(from: string, to: string, reason?: string) {
    const suffix = reason ? ` (${reason})` : '';
    super(`Transition ${from} -> ${to} is not permitted${suffix}`, {
      code: 'INVALID_TRANSITION',
      httpStatus: HTTP_STATUS.CONFLICT,
      details: { from, to },
    });
  }
}

export class PreconditionError extends DomainError {
  constructor(message: string, code = 'PRECONDITION_FAILED', details?: Record<string, unknown>) {
    super(message, { code, httpStatus: HTTP_STATUS.UNPROCESSABLE_ENTITY, details });
  }
}

export class UpstreamError extends DomainError {
  constructor(
    service: string,
    message: string,
    options?: { code?: string; status?: number; retryable?: boolean; cause?: unknown },
  ) {
    super(`${service}: ${message}`, {
      code: options?.code ?? 'UPSTREAM_ERROR',
      httpStatus: HTTP_STATUS.BAD_GATEWAY,
      retryable: options?.retryable ?? true,
      details: { service, ...(options?.status !== undefined ? { status: options.status } : {}) },
      cause: options?.cause,
    });
  }
}

/**
 * Outcome of a pure function that can fail for a domain reason. The core returns it;
 * the shell calls {@link unwrap} to turn the failure into the thrown error HTTP maps.
 */
export type Result<T, E> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

/** Shell only: returns the value or throws the carried error unchanged. */
export function unwrap<T>(result: Result<T, Error>): T {
  if (!result.ok) throw result.error;
  return result.value;
}
