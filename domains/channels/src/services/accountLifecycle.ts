import { type DbPool, withTenantTx } from '#generic/db.js';
import { scrubSecrets } from '#product/scrub.js';
import { type AccountEvent, viewEvents } from '../core/accountFlow.js';
import {
  insertAccountEventRow,
  listAccountEventRows,
  type NewAccountEvent,
} from '../repo/accountEventRepo.js';
import { APP_TX_OPTIONS } from './oauthRefresh.js';

const HISTORY_LIMIT = 200;

export interface AccountStore {
  pool: DbPool;
  tenantId: string;
}

export function recordAccountEvent(store: AccountStore, event: NewAccountEvent): Promise<void> {
  const message = event.message === undefined ? undefined : scrubSecrets(event.message);
  return withTenantTx(
    store.pool,
    store.tenantId,
    (tx) => insertAccountEventRow(tx, { ...event, message }),
    APP_TX_OPTIONS,
  );
}

/** The newest events first. */
export async function listAccountEvents(
  store: AccountStore,
  now = new Date(),
): Promise<AccountEvent[]> {
  const rows = await withTenantTx(
    store.pool,
    store.tenantId,
    (tx) => listAccountEventRows(tx, HISTORY_LIMIT),
    APP_TX_OPTIONS,
  );
  return viewEvents(rows, now);
}
