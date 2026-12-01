# Interface: UpdateThreadOccInput

## Properties

### actor

> **actor**: `"seller_auto"` \| `"seller_manual"` \| `"system"`

***

### amountCents?

> `optional` **amountCents?**: `number`

***

### eventType

> **eventType**: `"accepted"` \| `"declined"` \| `"counter_sent"` \| `"superseded"`

***

### expectedVersion

> **expectedVersion**: `number`

***

### idempotencyKey

> **idempotencyKey**: `string`

***

### newStatus

> **newStatus**: `"open"` \| `"awaiting_review"` \| `"accepted"` \| `"declined"` \| `"expired"` \| `"superseded_by_sale"`

***

### newTurn

> **newTurn**: `"terminal"` \| `"seller"` \| `"buyer"`

***

### rationale

> **rationale**: `string`

***

### sellerCounterCents?

> `optional` **sellerCounterCents?**: `number`

***

### threadId

> **threadId**: `string`
