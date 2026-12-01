# Interface: ListingPort

## Methods

### createListing()

> **createListing**(`accessToken`, `payload`, `options?`): `Promise`\<\{ `externalListingId`: `string`; `externalUrl?`: `string`; \}\>

#### Parameters

##### accessToken

`string`

##### payload

[`AdapterListingPayload`](AdapterListingPayload.md)

##### options?

###### draftOnly?

`boolean`

###### sandbox?

`boolean`

#### Returns

`Promise`\<\{ `externalListingId`: `string`; `externalUrl?`: `string`; \}\>

***

### delist()

> **delist**(`accessToken`, `externalListingId`): `Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

#### Parameters

##### accessToken

`string`

##### externalListingId

`string`

#### Returns

`Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

***

### getRemoteState()

> **getRemoteState**(`accessToken`, `externalListingId`): `Promise`\<[`RemoteListingState`](../../../../shared/src/interfaces/RemoteListingState.md)\>

#### Parameters

##### accessToken

`string`

##### externalListingId

`string`

#### Returns

`Promise`\<[`RemoteListingState`](../../../../shared/src/interfaces/RemoteListingState.md)\>

***

### pauseListing()

> **pauseListing**(`accessToken`, `externalListingId`): `Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

#### Parameters

##### accessToken

`string`

##### externalListingId

`string`

#### Returns

`Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

***

### resumeListing()

> **resumeListing**(`accessToken`, `externalListingId`): `Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

#### Parameters

##### accessToken

`string`

##### externalListingId

`string`

#### Returns

`Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

***

### updateListing()

> **updateListing**(`accessToken`, `externalListingId`, `patch`): `Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>

#### Parameters

##### accessToken

`string`

##### externalListingId

`string`

##### patch

`Partial`\<`Pick`\<[`AdapterListingPayload`](AdapterListingPayload.md), `"title"` \| `"description"` \| `"priceCents"`\>\>

#### Returns

`Promise`\<[`ListingMutationResult`](../type-aliases/ListingMutationResult.md)\>
