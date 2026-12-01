# Function: releaseLocalPickupReservation()

> **releaseLocalPickupReservation**(`tx`, `reservationId`, `reason?`): `Promise`\<\{ `itemId?`: `string`; `released`: `boolean`; \}\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### reservationId

`string`

### reason?

`"expired"` \| `"released"` = `'released'`

## Returns

`Promise`\<\{ `itemId?`: `string`; `released`: `boolean`; \}\>
