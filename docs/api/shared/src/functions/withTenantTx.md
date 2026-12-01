# Function: withTenantTx()

> **withTenantTx**\<`T`\>(`pool`, `tenantId`, `fn`, `options?`): `Promise`\<`T`\>

Runs `fn` inside a PostgreSQL transaction strictly bound to `tenantId`
via transaction-local `set_config('app.current_tenant_id', $1, true)`.

## Type Parameters

### T

`T`

## Parameters

### pool

[`DbPool`](../interfaces/DbPool.md)

### tenantId

`string`

### fn

(`tx`) => `Promise`\<`T`\>

### options?

#### role?

`string`

## Returns

`Promise`\<`T`\>
