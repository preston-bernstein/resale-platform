# Function: releaseItemReservation()

> **releaseItemReservation**(`tx`, `reservationId`, `reason?`): `Promise`\<\{ `itemId?`: `string`; `released`: `boolean`; \}\>

Releases an `active` reservation and atomically reverts `inventory.items`
`Sale Pending` → `Listed` so paused online channels resume.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### reservationId

`string`

### reason?

`"expired"` \| `"released"` = `'released'`

## Returns

`Promise`\<\{ `itemId?`: `string`; `released`: `boolean`; \}\>
