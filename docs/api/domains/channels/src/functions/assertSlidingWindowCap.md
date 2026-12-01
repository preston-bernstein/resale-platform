# Function: assertSlidingWindowCap()

> **assertSlidingWindowCap**(`tx`, `params`): `Promise`\<`void`\>

Generic PostgreSQL-backed sliding-window action cap guard per connection.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### actionKind

[`PacingActionKind`](../type-aliases/PacingActionKind.md)

#### cap

`number`

#### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

#### connectionId

`string`

#### errorKind?

`"relist_cooldown"` \| `"share_cap"`

#### retryAfterMs?

`number`

#### windowHours

`number`

## Returns

`Promise`\<`void`\>
