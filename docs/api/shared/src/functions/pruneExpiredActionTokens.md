# Function: pruneExpiredActionTokens()

> **pruneExpiredActionTokens**(`tx`): `Promise`\<`number`\>

Prunes expired rows from `core.consumed_action_tokens` (executed under `resale_worker_dispatcher`).

## Parameters

### tx

[`DbClient`](../interfaces/DbClient.md)

## Returns

`Promise`\<`number`\>
