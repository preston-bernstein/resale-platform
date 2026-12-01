# Function: computeNetParityGrossCents()

> **computeNetParityGrossCents**(`targetNetCents`, `fee`): `number`

Computes minimum gross asking/floor price (in cents) so net payout after fees
is at least `targetNetCents` using exact base-10 `Decimal` ceiling division.

## Parameters

### targetNetCents

`number`

### fee

[`FeeSchedule`](../interfaces/FeeSchedule.md)

## Returns

`number`
