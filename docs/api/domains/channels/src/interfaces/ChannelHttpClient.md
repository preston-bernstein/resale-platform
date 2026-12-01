# Interface: ChannelHttpClient

## Methods

### json()

> **json**\<`T`\>(`credential`, `method`, `path`, `body?`): `Promise`\<`T`\>

#### Type Parameters

##### T

`T`

#### Parameters

##### credential

`string`

##### method

`string`

##### path

`string`

##### body?

`unknown`

#### Returns

`Promise`\<`T`\>

***

### jsonOrNull()

> **jsonOrNull**\<`T`\>(`credential`, `path`, `init?`): `Promise`\<`T` \| `null`\>

#### Type Parameters

##### T

`T`

#### Parameters

##### credential

`string`

##### path

`string`

##### init?

`RequestInit`

#### Returns

`Promise`\<`T` \| `null`\>

***

### mutate()

> **mutate**(`credential`, `method`, `path`, `body?`): `Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

#### Parameters

##### credential

`string`

##### method

`string`

##### path

`string`

##### body?

`unknown`

#### Returns

`Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

***

### request()

> **request**(`credential`, `path`, `init?`): `Promise`\<`Response`\>

#### Parameters

##### credential

`string`

##### path

`string`

##### init?

`RequestInit` & `object`

#### Returns

`Promise`\<`Response`\>

***

### send()

> **send**(`credential`, `method`, `path`, `body?`): `Promise`\<`Response`\>

#### Parameters

##### credential

`string`

##### method

`string`

##### path

`string`

##### body?

`unknown`

#### Returns

`Promise`\<`Response`\>
