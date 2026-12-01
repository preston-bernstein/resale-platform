# Interface: DbClient

## Extended by

- [`DbDedicatedClient`](DbDedicatedClient.md)
- [`DbPool`](DbPool.md)

## Methods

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
