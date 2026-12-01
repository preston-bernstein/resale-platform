import { addDays, addMilliseconds } from 'date-fns';
import type { DbClient } from '#generic/db.js';
import { ValidationError } from '#generic/errors.js';
import type { ChannelId } from '#product/coreTypes.js';
import { ChannelCooldownError } from '../core/errors.js';
import {
  countPacingEventsInWindow,
  findLatestPacingOccurrence,
  type PacingActionKind,
  recordPacingEvent,
} from '../repo/pacingRepo.js';

export { type PacingActionKind, recordPacingEvent };

export const POSHMARK_RELIST_COOLDOWN_DAYS = 60;
export const POSHMARK_SHARE_CAP_24H = 3500;
const POSHMARK_SHARE_WINDOW_HOURS = 24;
const ONE_HOUR_MS = 3_600_000;

/**
 * Generic PostgreSQL-backed per-connection (and optional per-item) cooldown guard.
 */
export async function assertActionCooldown(
  tx: DbClient,
  params: {
    channel: ChannelId;
    connectionId: string;
    actionKind: PacingActionKind;
    cooldownDays: number;
    itemId?: string;
    errorKind?: 'relist_cooldown' | 'share_cap';
  },
): Promise<void> {
  if (!Number.isFinite(params.cooldownDays) || params.cooldownDays <= 0) {
    throw new ValidationError(`cooldownDays must be positive finite, got ${params.cooldownDays}`);
  }
  const latest = await findLatestPacingOccurrence(tx, params);
  if (latest) {
    throw new ChannelCooldownError(
      params.channel,
      params.errorKind ?? 'relist_cooldown',
      addDays(latest, params.cooldownDays),
    );
  }
}

/**
 * Generic PostgreSQL-backed sliding-window action cap guard per connection.
 */
export async function assertSlidingWindowCap(
  tx: DbClient,
  params: {
    channel: ChannelId;
    connectionId: string;
    actionKind: PacingActionKind;
    windowHours: number;
    cap: number;
    retryAfterMs?: number;
    errorKind?: 'relist_cooldown' | 'share_cap';
  },
): Promise<void> {
  if (!Number.isFinite(params.windowHours) || params.windowHours <= 0) {
    throw new ValidationError(`windowHours must be positive finite, got ${params.windowHours}`);
  }
  if (!Number.isSafeInteger(params.cap) || params.cap < 1) {
    throw new ValidationError(`cap must be a positive safe integer, got ${params.cap}`);
  }
  const count = await countPacingEventsInWindow(tx, params);
  if (count >= params.cap) {
    throw new ChannelCooldownError(
      params.channel,
      params.errorKind ?? 'share_cap',
      addMilliseconds(new Date(), params.retryAfterMs ?? ONE_HOUR_MS),
    );
  }
}

export function assertPoshmarkRelistAllowed(
  tx: DbClient,
  connectionId: string,
  itemId: string,
): Promise<void> {
  return assertActionCooldown(tx, {
    channel: 'poshmark',
    connectionId,
    itemId,
    actionKind: 'poshmark_delist',
    cooldownDays: POSHMARK_RELIST_COOLDOWN_DAYS,
    errorKind: 'relist_cooldown',
  });
}

export function assertPoshmarkShareAllowed(
  tx: DbClient,
  connectionId: string,
  cap = POSHMARK_SHARE_CAP_24H,
): Promise<void> {
  return assertSlidingWindowCap(tx, {
    channel: 'poshmark',
    connectionId,
    actionKind: 'poshmark_share',
    windowHours: POSHMARK_SHARE_WINDOW_HOURS,
    cap,
    errorKind: 'share_cap',
  });
}
