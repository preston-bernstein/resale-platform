# Interface: ExternalWebhookAdapterConfig

## Properties

### channel

> **channel**: [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

***

### endpointUrl

> **endpointUrl**: `string`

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

### signingSecret

> **signingSecret**: `string`

***

### timeoutMs?

> `optional` **timeoutMs?**: `number`
