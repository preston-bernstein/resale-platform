# Interface: IngestSaleEmailResult

## Properties

### candidateItemIds?

> `optional` **candidateItemIds?**: `string`[]

***

### fanout?

> `optional` **fanout?**: [`SaleFanoutResult`](SaleFanoutResult.md)

***

### matchedItemId?

> `optional` **matchedItemId?**: `string`

***

### parsed

> **parsed**: [`ParsedSaleNotification`](ParsedSaleNotification.md) \| `null`

***

### status

> **status**: `"conflict_double_sale"` \| `"sold_and_fanned_out"` \| `"ignored_already_same_channel"` \| `"ignored_not_sale"` \| `"unmatched"` \| `"ambiguous"`
