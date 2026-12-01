# Interface: EtsyAdapterConfig

## Properties

### apiKey

> **apiKey**: `string`

***

### draftOnlyDefault?

> `optional` **draftOnlyDefault?**: `boolean`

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

### shopId

> **shopId**: `string`
