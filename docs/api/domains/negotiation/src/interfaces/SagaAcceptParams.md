# Interface: SagaAcceptParams

## Properties

### agreedPriceCents

> **agreedPriceCents**: `number`

***

### bindingMode

> **bindingMode**: [`BindingMode`](../../../../shared/src/type-aliases/BindingMode.md)

***

### channel

> **channel**: [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

***

### expectedVersion

> **expectedVersion**: `number`

***

### externalAcceptFn

> **externalAcceptFn**: () => `Promise`\<`void`\>

#### Returns

`Promise`\<`void`\>

***

### idempotencyKey

> **idempotencyKey**: `string`

***

### itemId

> **itemId**: `string`

***

### pool

> **pool**: [`DbPool`](../../../../shared/src/interfaces/DbPool.md)

***

### tenantId

> **tenantId**: `string`

***

### threadId

> **threadId**: `string`
