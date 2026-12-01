# Interface: DbPool

## Extends

- [`DbClient`](DbClient.md)

## Methods

### close()

> **close**(): `Promise`\<`void`\>

#### Returns

`Promise`\<`void`\>

***

### exec()

> **exec**(`sql`): `Promise`\<`void`\>

#### Parameters

##### sql

`string`

#### Returns

`Promise`\<`void`\>

***

### query()

> **query**\<`T`\>(`sql`, `params?`): `Promise`\<[`QueryResult`](QueryResult.md)\<`T`\>\>

#### Type Parameters

##### T

`T` *extends* `QueryResultRow` = `QueryResultRow`

#### Parameters

##### sql

`string`

##### params?

readonly `unknown`[]

#### Returns

`Promise`\<[`QueryResult`](QueryResult.md)\<`T`\>\>

#### Inherited from

[`DbClient`](DbClient.md).[`query`](DbClient.md#query)

***

### transaction()

> **transaction**\<`T`\>(`fn`): `Promise`\<`T`\>

#### Type Parameters

##### T

`T`

#### Parameters

##### fn

(`tx`) => `Promise`\<`T`\>

#### Returns

`Promise`\<`T`\>

***

### withDedicatedClient()?

> `optional` **withDedicatedClient**\<`T`\>(`fn`): `Promise`\<`T`\>

#### Type Parameters

##### T

`T`

#### Parameters

##### fn

(`client`) => `Promise`\<`T`\>

#### Returns

`Promise`\<`T`\>
