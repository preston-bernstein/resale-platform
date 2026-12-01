# Function: transitionItemStatus()

> **transitionItemStatus**(`tx`, `transition`): `Promise`\<\{ `updated`: `true`; \} \| \{ `currentStatus`: [`ItemStatus`](../../../../shared/src/type-aliases/ItemStatus.md) \| `null`; `updated`: `false`; \}\>

Single narrow domain transition seam for `inventory.items.status`.
Downstream domains (`listings`, `negotiation`) call this inside an active tenant tx.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### transition

[`ItemStatusTransition`](../interfaces/ItemStatusTransition.md)

## Returns

`Promise`\<\{ `updated`: `true`; \} \| \{ `currentStatus`: [`ItemStatus`](../../../../shared/src/type-aliases/ItemStatus.md) \| `null`; `updated`: `false`; \}\>
