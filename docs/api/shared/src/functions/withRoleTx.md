# Function: withRoleTx()

> **withRoleTx**\<`T`\>(`pool`, `role`, `fn`): `Promise`\<`T`\>

Runs `fn` inside a PostgreSQL transaction under a specific database role without
binding a tenant GUC (e.g., dispatcher, webhook ingestor, or pinned per-tenant UI roles).

## Type Parameters

### T

`T`

## Parameters

### pool

[`DbPool`](../interfaces/DbPool.md)

### role

`string`

### fn

(`tx`) => `Promise`\<`T`\>

## Returns

`Promise`\<`T`\>
