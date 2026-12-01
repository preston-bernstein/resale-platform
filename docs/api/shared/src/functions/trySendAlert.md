# Function: trySendAlert()

> **trySendAlert**(`alertSink`, `message`): `Promise`\<`string` \| `undefined`\>

Best-effort alert dispatcher that never throws (ensuring transient alert/ntfy
outages never roll back an ACID DB lock or crash an offer/refresh workflow).

## Parameters

### alertSink

[`AlertSink`](../interfaces/AlertSink.md) \| `undefined`

### message

[`NtfyMessage`](../interfaces/NtfyMessage.md)

## Returns

`Promise`\<`string` \| `undefined`\>
