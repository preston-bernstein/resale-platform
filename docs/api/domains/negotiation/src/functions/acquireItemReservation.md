# Function: acquireItemReservation()

> **acquireItemReservation**(`tx`, `input`): `Promise`\<\{ `reservationId`: `string`; \}\>

Atomically acquires the sole `active` 1-of-1 reservation on `item_id`
and transitions `inventory.items` `Listed` → `Sale Pending` in the same transaction.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### input

[`AcquireReservationInput`](../interfaces/AcquireReservationInput.md)

## Returns

`Promise`\<\{ `reservationId`: `string`; \}\>
