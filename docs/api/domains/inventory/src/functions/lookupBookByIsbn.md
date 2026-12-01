# Function: lookupBookByIsbn()

> **lookupBookByIsbn**(`rawIsbn`, `fetchImpl?`): `Promise`\<[`IsbnLookupResult`](../interfaces/IsbnLookupResult.md) \| `null`\>

Decoupled Open Library ISBN lookup helper powered by generic HTTP client + `isbn3`.

## Parameters

### rawIsbn

`string`

### fetchImpl?

(`input`, `init?`) => `Promise`\<`Response`\>

## Returns

`Promise`\<[`IsbnLookupResult`](../interfaces/IsbnLookupResult.md) \| `null`\>
