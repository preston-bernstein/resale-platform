import { DomainError, HTTP_STATUS } from '#generic/errors.js';
import type { ChannelId, ItemCategory } from '#product/coreTypes.js';
import { scrubSecrets } from '#product/scrub.js';

export class ConnectorError extends DomainError {
  constructor(
    message: string,
    options: {
      code: string;
      httpStatus: number;
      retryable?: boolean;
      details?: Record<string, unknown>;
      cause?: unknown;
    },
  ) {
    super(scrubSecrets(message), options);
  }
}

export class ConnectorGatingError extends ConnectorError {
  constructor(
    readonly kind: 'missing_consent' | 'connection_not_active' | 'circuit_open',
    readonly connectionId: string,
  ) {
    super(`Connector call blocked: ${kind} for connection ${connectionId}`, {
      code: 'CONNECTOR_GATING',
      httpStatus:
        kind === 'circuit_open' ? HTTP_STATUS.SERVICE_UNAVAILABLE : HTTP_STATUS.PRECONDITION_FAILED,
      retryable: kind === 'circuit_open',
      details: { kind, connectionId },
    });
  }
}

export class UnsupportedCategoryError extends ConnectorError {
  constructor(
    readonly channel: ChannelId,
    readonly category: ItemCategory,
  ) {
    super(`Channel ${channel} does not support category ${category}`, {
      code: 'UNSUPPORTED_CATEGORY',
      httpStatus: HTTP_STATUS.UNPROCESSABLE_ENTITY,
      details: { channel, category },
    });
  }
}

export class ConnectorNotConfiguredError extends ConnectorError {
  constructor(
    readonly channel: ChannelId,
    readonly missingVar: string,
  ) {
    super(`${channel} adapter not configured: missing ${missingVar}`, {
      code: 'CONNECTOR_NOT_CONFIGURED',
      httpStatus: HTTP_STATUS.SERVICE_UNAVAILABLE,
      details: { channel, missingVar },
    });
  }
}

export class ConnectorUnsupportedOperationError extends ConnectorError {
  constructor(
    readonly channel: ChannelId,
    readonly operation: string,
  ) {
    super(`${channel} automation has no recipe for ${operation}`, {
      code: 'UNSUPPORTED_OPERATION',
      httpStatus: HTTP_STATUS.UNPROCESSABLE_ENTITY,
      details: { channel, operation },
    });
  }
}

export class ConnectorRateLimitedError extends ConnectorError {
  constructor(
    readonly channel: ChannelId,
    readonly retryAfterMs: number,
  ) {
    super(`Rate limited by ${channel}; retry after ${retryAfterMs}ms`, {
      code: 'CONNECTOR_RATE_LIMITED',
      httpStatus: HTTP_STATUS.TOO_MANY_REQUESTS,
      retryable: true,
      details: { channel, retryAfterMs },
    });
  }
}

export class ChannelCooldownError extends ConnectorError {
  constructor(
    readonly channel: ChannelId,
    readonly kind: 'relist_cooldown' | 'share_cap',
    readonly cooldownUntil: Date,
  ) {
    super(`${channel} blocked by ${kind} until ${cooldownUntil.toISOString()}`, {
      code: 'CHANNEL_COOLDOWN',
      httpStatus: HTTP_STATUS.TOO_MANY_REQUESTS,
      retryable: true,
      details: { channel, kind, cooldownUntil: cooldownUntil.toISOString() },
    });
  }
}

export class ConnectorAuthRevokedError extends ConnectorError {
  constructor(
    readonly channel: ChannelId,
    readonly connectionId: string,
  ) {
    super(`${channel} OAuth credentials revoked (invalid_grant) for connection ${connectionId}`, {
      code: 'CONNECTOR_AUTH_REVOKED',
      httpStatus: HTTP_STATUS.UNAUTHORIZED,
      details: { channel, connectionId },
    });
  }
}

export class ConnectorPlatformError extends ConnectorError {
  constructor(
    readonly channel: ChannelId,
    readonly platformCode: string,
    rawMessage: string,
    cause?: unknown,
  ) {
    super(`[${channel}] ${platformCode}: ${scrubSecrets(rawMessage)}`, {
      cause,
      code: platformCode,
      httpStatus: HTTP_STATUS.BAD_GATEWAY,
      retryable: true,
      details: { channel, platformCode },
    });
  }
}
