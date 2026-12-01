# Interface: DbDedicatedClient

## Extends

- [`DbClient`](DbClient.md)

## Methods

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
