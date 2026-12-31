import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  DomainError,
  HTTP_STATUS,
  InvalidTransitionError,
  NotFoundError,
  PreconditionError,
  UpstreamError,
  ValidationError,
} from './errors.js';

describe('shared/generic/errors', () => {
  it('constructs typed DomainError subclasses with accurate HTTP status, codes, retryability, and details', () => {
    const validation = new ValidationError('Invalid ISBN', { field: 'isbn' });
    expect(validation).toBeInstanceOf(DomainError);
    expect(validation.name).toBe('ValidationError');
    expect(validation.httpStatus).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(validation.code).toBe('VALIDATION_ERROR');
    expect(validation.retryable).toBe(false);
    expect(validation.details).toEqual({ field: 'isbn' });

    const notFound = new NotFoundError('Item', 'item-123');
    expect(notFound.httpStatus).toBe(HTTP_STATUS.NOT_FOUND);
    expect(notFound.message).toBe('Item item-123 not found');
    expect(notFound.details).toEqual({ entity: 'Item', id: 'item-123' });

    const conflict = new ConflictError('Item is already reserved', 'ITEM_NOT_LISTED', {
      status: 'Sold',
    });
    expect(conflict.httpStatus).toBe(HTTP_STATUS.CONFLICT);
    expect(conflict.code).toBe('ITEM_NOT_LISTED');

    const transition = new InvalidTransitionError('Sold', 'Listed', 'terminal');
    expect(transition.httpStatus).toBe(HTTP_STATUS.CONFLICT);
    expect(transition.code).toBe('INVALID_TRANSITION');
    expect(transition.message).toContain('Sold -> Listed');
    expect(transition.message).toContain('(terminal)');

    const precondition = new PreconditionError('Missing canonical price', 'MISSING_PRICE');
    expect(precondition.httpStatus).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(precondition.code).toBe('MISSING_PRICE');

    const cause = new Error('ECONNRESET');
    const upstream = new UpstreamError('Open Library', 'lookup failed', {
      status: 503,
      cause,
    });
    expect(upstream.httpStatus).toBe(HTTP_STATUS.BAD_GATEWAY);
    expect(upstream.retryable).toBe(true);
    expect(upstream.cause).toBe(cause);
    expect(upstream.details).toEqual({ service: 'Open Library', status: 503 });
    expect(new ConflictError('taken', 'TAKEN', undefined, cause).cause).toBe(cause);
  });
});
