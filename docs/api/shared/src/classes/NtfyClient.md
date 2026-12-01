# Class: NtfyClient

Publishes alerts via ntfy's JSON API (`POST <baseUrl>`) so Unicode characters,
em-dashes, newlines, or commas/semicolons in item titles and action URLs never
break HTTP header encoding or allow Actions header delimiter injection.

## Implements

- [`AlertSink`](../interfaces/AlertSink.md)

## Constructors

### Constructor

> **new NtfyClient**(`baseUrl`, `topic`, `token?`, `fetchImpl?`): `NtfyClient`

#### Parameters

##### baseUrl

`string`

##### topic

`string`

##### token?

`string`

##### fetchImpl?

(`input`, `init?`) => `Promise`\<`Response`\>

#### Returns

`NtfyClient`

## Methods

### send()

> **send**(`message`): `Promise`\<`void`\>

#### Parameters

##### message

[`NtfyMessage`](../interfaces/NtfyMessage.md)

#### Returns

`Promise`\<`void`\>

#### Implementation of

[`AlertSink`](../interfaces/AlertSink.md).[`send`](../interfaces/AlertSink.md#send)
