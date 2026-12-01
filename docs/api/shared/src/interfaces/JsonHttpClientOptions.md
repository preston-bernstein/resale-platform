# Interface: JsonHttpClientOptions

## Properties

### baseUrl?

> `optional` **baseUrl?**: `string`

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

### retryLimit?

> `optional` **retryLimit?**: `number`

***

### timeoutMs?

> `optional` **timeoutMs?**: `number`
