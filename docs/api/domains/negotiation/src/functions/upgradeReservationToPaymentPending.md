# Function: upgradeReservationToPaymentPending()

> **upgradeReservationToPaymentPending**(`tx`, `reservationId`, `ttlHours?`): `Promise`\<`boolean`\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### reservationId

`string`

### ttlHours?

`number` = `DEFAULT_PAYMENT_PENDING_HOURS`

## Returns

`Promise`\<`boolean`\>
