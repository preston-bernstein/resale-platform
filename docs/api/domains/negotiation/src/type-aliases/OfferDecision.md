# Type Alias: OfferDecision

> **OfferDecision** = \{ `action`: `"accept"`; `estimatedNetCents`: `number`; `rationale`: `string`; \} \| \{ `action`: `"counter"`; `counterCents`: `number`; `estimatedNetCents`: `number`; `rationale`: `string`; \} \| \{ `action`: `"decline"`; `estimatedNetCents`: `number`; `rationale`: `string`; \} \| \{ `action`: `"manual_review"`; `estimatedNetCents`: `number`; `rationale`: `string`; `suggestedCounterCents?`: `number`; \}
