# Interface: FeeSchedule

## Extended by

- [`ChannelFeeProfile`](../../../domains/listings/src/interfaces/ChannelFeeProfile.md)

## Properties

### feePercentBps

> **feePercentBps**: `number`

Percentage fee in basis points (e.g., 2000 = 20.00%, 1325 = 13.25%, 0 = fee-free).

***

### fixedFeeCents

> **fixedFeeCents**: `number`

Fixed fee in cents (or flat fee when gross is below `flatFeeBelowCents`).

***

### flatFeeBelowCents?

> `optional` **flatFeeBelowCents?**: `number`

Optional gross-price threshold in cents below which `fixedFeeCents` applies instead of percentage.

***

### roundingMode

> **roundingMode**: [`RoundingMode`](../type-aliases/RoundingMode.md)
