# Function: exportInventoryCsv()

> **exportInventoryCsv**(`rows`): `string`

Exports canonical inventory rows to RFC 4180 CSV using `csv-stringify` (MIT),
neutralizing leading spreadsheet formula triggers (`=`, `+`, `-`, `@`, tab, CR).

## Parameters

### rows

readonly `Record`\<`string`, `unknown`\>[]

## Returns

`string`
