# Function: respondToOfferThread()

> **respondToOfferThread**(`tx`, `input`): `Promise`\<\{ `decision`: `string`; `reservationId?`: `string`; `threadId`: `string`; \}\>

Applies an operator Accept / Counter / Decline decision with OCC version checking
and 1-of-1 reservation mutex protection on Accept.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### input

[`RespondOfferInput`](../interfaces/RespondOfferInput.md)

## Returns

`Promise`\<\{ `decision`: `string`; `reservationId?`: `string`; `threadId`: `string`; \}\>
