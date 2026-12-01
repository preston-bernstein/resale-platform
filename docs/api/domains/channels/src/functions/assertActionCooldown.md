# Function: assertActionCooldown()

> **assertActionCooldown**(`tx`, `params`): `Promise`\<`void`\>

Generic PostgreSQL-backed per-connection (and optional per-item) cooldown guard.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### actionKind

[`PacingActionKind`](../type-aliases/PacingActionKind.md)

#### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

#### connectionId

`string`

#### cooldownDays

`number`

#### errorKind?

`"relist_cooldown"` \| `"share_cap"`

#### itemId?

`string`

## Returns

`Promise`\<`void`\>
