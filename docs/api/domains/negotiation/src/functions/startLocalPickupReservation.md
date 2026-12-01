# Function: startLocalPickupReservation()

> **startLocalPickupReservation**(`tx`, `params`): `Promise`\<\{ `expiresAt`: `Date`; `reservationId`: `string`; \}\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### agreedPriceCents

`number`

#### buyerLabel

`string`

#### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

#### holdMinutes?

`number`

#### itemId

`string`

## Returns

`Promise`\<\{ `expiresAt`: `Date`; `reservationId`: `string`; \}\>
