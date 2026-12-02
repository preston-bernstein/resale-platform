# Interface: OAuth2CodeExchangeConfig

## Properties

### authMethod?

> `optional` **authMethod?**: `"post"` \| `"none"` \| `"basic"`

***

### clientId

> **clientId**: `string`

***

### clientSecret?

> `optional` **clientSecret?**: `string`

***

### code

> **code**: `string`

***

### codeVerifier

> **codeVerifier**: `string`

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

### redirectUri

> **redirectUri**: `string`

***

### timeoutMs?

> `optional` **timeoutMs?**: `number`

***

### tokenEndpoint

> **tokenEndpoint**: `string`
