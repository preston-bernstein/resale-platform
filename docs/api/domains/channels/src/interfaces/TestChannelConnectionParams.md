# Interface: TestChannelConnectionParams

## Properties

### channel

> **channel**: [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

***

### environment?

> `optional` **environment?**: [`ChannelEnvironment`](../type-aliases/ChannelEnvironment.md)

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

### tenantId

> **tenantId**: `string`
