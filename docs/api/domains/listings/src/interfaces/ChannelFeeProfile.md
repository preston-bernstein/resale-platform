# Interface: ChannelFeeProfile

## Extends

- [`FeeSchedule`](../../../../shared/src/interfaces/FeeSchedule.md)

## Properties

### channel

> **channel**: [`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

***

### feePercentBps

> **feePercentBps**: `number`

Percentage fee in basis points (e.g., 2000 = 20.00%, 1325 = 13.25%, 0 = fee-free).

#### Inherited from

[`FeeSchedule`](../../../../shared/src/interfaces/FeeSchedule.md).[`feePercentBps`](../../../../shared/src/interfaces/FeeSchedule.md#feepercentbps)

***

### fixedFeeCents

> **fixedFeeCents**: `number`

Fixed fee in cents (or flat fee when gross is below `flatFeeBelowCents`).

#### Inherited from

[`FeeSchedule`](../../../../shared/src/interfaces/FeeSchedule.md).[`fixedFeeCents`](../../../../shared/src/interfaces/FeeSchedule.md#fixedfeecents)

***

### flatFeeBelowCents?

> `optional` **flatFeeBelowCents?**: `number`

Optional gross-price threshold in cents below which `fixedFeeCents` applies instead of percentage.

#### Inherited from

[`FeeSchedule`](../../../../shared/src/interfaces/FeeSchedule.md).[`flatFeeBelowCents`](../../../../shared/src/interfaces/FeeSchedule.md#flatfeebelowcents)

***

### pricingStrategy

> **pricingStrategy**: `"canonical_gross"` \| `"net_parity"`

***

### roundingMode

> **roundingMode**: [`RoundingMode`](../../../../shared/src/type-aliases/RoundingMode.md)

#### Inherited from

[`FeeSchedule`](../../../../shared/src/interfaces/FeeSchedule.md).[`roundingMode`](../../../../shared/src/interfaces/FeeSchedule.md#roundingmode)
