# Function: handleExpiredReservation()

> **handleExpiredReservation**(`tx`, `reservation`, `alertSink?`): `Promise`\<`"released"` \| `"alerted"` \| `"skipped"`\>

Handles an expired active reservation inside a tenant-pinned transaction:
auto-releases crashed `api_accept_inflight` locks, or stamps `expiry_alerted_at`
and fires a single high-priority ntfy alert for expired `local_pickup` / `payment_pending` holds.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### reservation

#### id

`string`

#### kind

[`ReservationKind`](../type-aliases/ReservationKind.md)

### alertSink?

[`AlertSink`](../../../../shared/src/interfaces/AlertSink.md)

## Returns

`Promise`\<`"released"` \| `"alerted"` \| `"skipped"`\>
