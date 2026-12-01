# Function: lookupDiscogsRelease()

> **lookupDiscogsRelease**(`releaseId`, `userAgent`, `token?`, `fetchImpl?`): `Promise`\<[`DiscogsLookupResult`](../interfaces/DiscogsLookupResult.md) \| `null`\>

Decoupled Discogs release lookup helper for fast music_media intake powered by `ky`.

## Parameters

### releaseId

`number`

### userAgent

`string`

### token?

`string`

### fetchImpl?

(`input`, `init?`) => `Promise`\<`Response`\>

## Returns

`Promise`\<[`DiscogsLookupResult`](../interfaces/DiscogsLookupResult.md) \| `null`\>
