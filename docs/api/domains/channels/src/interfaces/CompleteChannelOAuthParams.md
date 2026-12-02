# Interface: CompleteChannelOAuthParams

## Properties

### callbackUrl?

> `optional` **callbackUrl?**: `string`

***

### channel

> **channel**: [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

***

### code?

> `optional` **code?**: `string`

***

### fetchImpl?

> `optional` **fetchImpl?**: (`input`, `init?`) => `Promise`\<`Response`\>

#### Parameters

##### input

`string` \| `URL` \| `Request`

##### init?

`RequestInit`

#### Returns

`Promise`\<`Response`\>

***

### keyRing

> **keyRing**: [`KeyRing`](../../../../shared/src/interfaces/KeyRing.md)

***

### pool

> **pool**: [`DbPool`](../../../../shared/src/interfaces/DbPool.md)

***

### state?

> `optional` **state?**: `string`

***

### tenantId

> **tenantId**: `string`
