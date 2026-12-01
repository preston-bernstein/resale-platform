# Function: updateThreadWithOcc()

> **updateThreadWithOcc**(`tx`, `params`): `Promise`\<`boolean`\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### params

#### actor

`"seller_auto"` \| `"seller_manual"` \| `"system"`

#### amountCents?

`number`

#### eventType

`"accepted"` \| `"declined"` \| `"counter_sent"` \| `"superseded"`

#### expectedVersion

`number`

#### idempotencyKey

`string`

#### newStatus

`"open"` \| `"awaiting_review"` \| `"accepted"` \| `"declined"` \| `"expired"` \| `"superseded_by_sale"`

#### newTurn

`"terminal"` \| `"seller"` \| `"buyer"`

#### rationale

`string`

#### sellerCounterCents?

`number`

#### threadId

`string`

## Returns

`Promise`\<`boolean`\>
