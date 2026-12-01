# Function: requireFirstRow()

> **requireFirstRow**\<`T`\>(`rows`, `context`): `T`

Extracts the first row from a query expected to return at least one row (e.g. `INSERT ... RETURNING`),
replacing unsafe `!` non-null assertions with an explicit runtime check.

## Type Parameters

### T

`T`

## Parameters

### rows

readonly `T`[]

### context

`string`

## Returns

`T`
