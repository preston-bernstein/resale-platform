# Function: listExpiredActiveReservations()

> **listExpiredActiveReservations**(`tx`, `limit?`): `Promise`\<`object`[]\>

Dispatcher query: lists expired active reservations that need action, prioritizing
crashed `api_accept_inflight` locks first and skipping already-alerted operator holds.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### limit?

`number` = `DEFAULT_EXPIRED_RESERVATIONS_LIMIT`

## Returns

`Promise`\<`object`[]\>
