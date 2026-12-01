# Interface: ChannelHttpClientOptions

## Properties

### baseUrl

> **baseUrl**: `string`

***

### buildAuthHeaders

> **buildAuthHeaders**: (`credential`) => `Record`\<`string`, `string`\>

#### Parameters

##### credential

`string`

#### Returns

`Record`\<`string`, `string`\>

***

### channel

> **channel**: [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

***

### defaultHeaders?

> `optional` **defaultHeaders?**: `Record`\<`string`, `string`\>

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

### timeoutMs?

> `optional` **timeoutMs?**: `number`
