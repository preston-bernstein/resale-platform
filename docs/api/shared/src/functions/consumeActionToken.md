# Function: consumeActionToken()

> **consumeActionToken**(`tx`, `claims`): `Promise`\<`boolean`\>

Atomically records a consumed action token JTI under tenant RLS.
Returns `false` if the token was already consumed (replay detected).

## Parameters

### tx

[`DbClient`](../interfaces/DbClient.md)

### claims

[`VerifiedActionToken`](../interfaces/VerifiedActionToken.md)

## Returns

`Promise`\<`boolean`\>
