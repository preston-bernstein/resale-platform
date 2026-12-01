# Function: computeDiscountBps()

> **computeDiscountBps**(`askCents`, `discountedCents`, `maxBps?`): `number`

Computes the clamped discount in basis points (0..maxBps) from `askCents` down to `discountedCents`.

## Parameters

### askCents

`number`

### discountedCents

`number`

### maxBps?

`number` = `DEFAULT_MAX_DISCOUNT_BPS`

## Returns

`number`
